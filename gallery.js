const photos = [
  ['Scarlet Buds', 'Red flower buds in sunlight against deep blue shade', '50mm   ƒ/4.8'],
  ['Window Seat', 'A vacant table by a window overlooking trees', '56mm   ƒ/1.7', true],
  ['Canopy', 'Small orange blossoms among feathery green leaves', '50mm   ƒ/4.8', true],
  ['After Rain', 'Blue and gold reflections on a wet ochre surface', '50mm   ƒ/4.8'],
  ['Periwinkle', 'A pink flower with a dark magenta center', '50mm   ƒ/4.8'],
  ['Woven', 'Three small woven baskets hanging from ropes', '56mm   ƒ/1.7', true],
  ['Five Petals', 'A single white flower between green leaves', '50mm   ƒ/4.8'],
  ['Night Light', 'A glowing garden lamp framed by leaves', '56mm   ƒ/1.7', true]
];
const get = id => document.getElementById(id);
const main = document.querySelector('main');
const strip = get('strip');
const catalog = get('catalog');
const about = get('about');
let current = 0;
function show(index) {
  current = (index + photos.length) % photos.length;
  const [title, alt, settings, vertical] = photos[current];
  const photo = get('photo');
  photo.src = photos[current][4] || 'images/' + (current + 1) + '.webp';
  photo.alt = alt;
  photo.classList.toggle('vertical', !!vertical);
  get('title').textContent = title;
  get('settings').textContent = settings;
  get('settings').hidden = !settings;
  document.querySelector('.camera').firstChild.nextSibling.textContent = current < 8 ? 'Fujifilm X-T50' : 'Frames by Borno';
  get('number').textContent = String(current + 1).padStart(2, '0');
  strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
  strip.children[current].setAttribute('aria-current', 'true');
  strip.children[current].scrollIntoView({block:'nearest',inline:'nearest'});
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    photo.animate([{opacity:.55},{opacity:1}], {duration:320});
  }
}
function addTile([title,,,,,small], index) {
  const thumb = document.createElement('button');
  thumb.setAttribute('aria-label', title);
  const image = new Image();
  image.src = small || 'images/' + (index + 1) + '-small.webp';
  image.alt = '';
  thumb.append(image);
  strip.append(thumb);
  thumb.onclick = () => show(index);
  const tile = thumb.cloneNode(true);
  tile.append(title);
  tile.onclick = () => { catalog.close(); show(index); };
  get('grid').append(tile);
}
photos.forEach(addTile);
fetch('/api/photos').then(response=>response.json()).then(rows=>{
  for (const row of rows) {
    const photo = [row.title,row.title,row.settings,row.vertical,row.url,row.thumb];
    addTile(photo, photos.length);
    photos.push(photo);
  }
  get('total').textContent = String(photos.length).padStart(2,'0');
}).catch(()=>console.warn('Showing the original collection.'));
function toggleView() {
  const fit = main.classList.toggle('fit');
  get('frame').setAttribute('aria-label', fit ? 'Return to gallery' : 'View full photograph');
  get(fit ? 'exit' : 'expand').focus({preventScroll:true});
}
get('prev').onclick = () => show(current - 1);
get('next').onclick = () => show(current + 1);
get('browse').onclick = () => catalog.showModal();
get('bio').onclick = () => about.showModal();
get('see').onclick = () => { about.close(); catalog.showModal(); };
document.querySelectorAll('.close').forEach(button => button.onclick = () => button.parentElement.close());
get('expand').onclick = get('exit').onclick = toggleView;
document.addEventListener('keydown', event => {
  if (catalog.open || about.open) return;
  if (event.key === 'ArrowRight') show(current + 1);
  if (event.key === 'ArrowLeft') show(current - 1);
  if (event.key === 'Escape' && main.classList.contains('fit')) toggleView();
});
const frame = get('frame');
let start, swiped;
frame.onpointerdown = event => {
  start = event.clientX;
  swiped = false;
  frame.setPointerCapture(event.pointerId);
};
frame.onpointerup = event => {
  const distance = event.clientX - start;
  swiped = Math.abs(distance) > 45;
  if (swiped) show(current + (distance < 0 ? 1 : -1));
};
frame.ondragstart = () => false;
frame.onclick = event => { if (!swiped || !event.detail) toggleView(); };
show(0);
