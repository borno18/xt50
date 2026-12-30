const $ = id => document.getElementById(id);
const message = text => $('status').textContent = text;
let key = '';
const queue = new Map();
async function request(method, data) {
  const response = await fetch('/api/photos', {
    method, cache:'no-store',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify(data)
  });
  const result = await response.json().catch(()=>({}));
  if (!response.ok) throw Error(result.error || 'Upload failed. Try a smaller photo.');
  return result;
}
function card(parent, src, caption, action, callback) {
  const row = document.createElement('article');
  const img = new Image();
  img.src = src;
  img.alt = caption;
  const details = document.createElement('div');
  details.textContent = caption;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = action;
  button.onclick = callback;
  row.append(img,details,button);
  parent.append(row);
  return details;
}
async function refresh() {
  const rows = await request('GET');
  $('library').replaceChildren();
  if (!rows.length) $('library').textContent = 'No new uploads yet.';
  for (const photo of rows.reverse()) {
    card($('library'),photo.thumb,photo.title,'Delete',async()=>{
      if (!confirm('Remove “'+photo.title+'” from the public gallery and storage?')) return;
      try {
        await request('DELETE',{pathname:photo.pathname});
        message('Removed. The gallery may take 15 seconds to update.');
        await refresh();
      } catch(error) {message(error.message);}
    });
  }
}
$('login').onsubmit = async event=>{
  event.preventDefault();
  key = $('key').value.trim();
  message('Signing in…');
  try {
    await request('POST',{action:'login'});
    $('login').reset();
    $('login').hidden = true;
    $('studio').hidden = $('logout').hidden = false;
    message('');
    await refresh();
  } catch(error) {message(error.message);}
};
$('logout').onclick = ()=>location.reload();

function field(parent, label, value, maxLength) {
  const wrapper = document.createElement('label');
  wrapper.textContent = label;
  const input = document.createElement('input');
  input.maxLength = maxLength;
  input.value = value.slice(0,maxLength);
  wrapper.append(input);
  parent.append(wrapper);
  return input;
}
function remove(row) {
  URL.revokeObjectURL(queue.get(row).src);
  queue.delete(row);
  row.remove();
  $('confirm').hidden = !queue.size;
  if (!queue.size) $('free').checked = false;
}
function add(files) {
  $('free').checked = false;
  message('');
  for (const file of files) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
      message('Skipped unsupported files. Choose JPEG, PNG or WebP.');
      continue;
    }
    const src = URL.createObjectURL(file);
    const details = card($('queue'),src,'','Remove',()=>remove(details.parentElement));
    const title = field(details,'Photo title','',80);
    title.required = true;
    const settings = field(details,'Camera settings (optional)','',60);
    queue.set(details.parentElement,{src,title,settings});
  }
  $('confirm').hidden = !queue.size;
}
$('files').onchange = event=>{add(event.target.files);event.target.value='';};
$('drop').ondragover = event=>{event.preventDefault();$('drop').classList.add('over');};
$('drop').ondragleave = ()=>$('drop').classList.remove('over');
$('drop').ondrop = event=>{
  event.preventDefault();
  $('drop').classList.remove('over');
  if (!$('publish').inert) add(event.dataTransfer.files);
};
function encode(img,size,quality) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  let data = canvas.toDataURL('image/webp',quality);
  if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg',quality);
  return data.split(',')[1];
}
$('publish').onsubmit = async event=>{
  event.preventDefault();
  $('publish').inert = true;
  try {
    for (const [row,{title,settings}] of queue) {
      message('Publishing '+title.value+'…');
      const img = row.querySelector('img');
      await img.decode();
      let image = encode(img,2560,.88);
      if (image.length>3400000) image = encode(img,1920,.8);
      await request('POST',{title:title.value,settings:settings.value,peopleFree:$('free').checked,
        image,thumb:encode(img,520,.8),vertical:img.naturalHeight>img.naturalWidth});
      remove(row);
    }
    message('Published. Refresh the portfolio in 15 seconds to see your photos.');
  } catch(error) {message(error.message);}
  finally {
    $('publish').inert = false;
    await refresh().catch(()=>message('Could not refresh uploads. Sign in again to check.'));
  }
};
