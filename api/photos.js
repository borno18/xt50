import {scrypt, randomUUID, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {list, put, del} from '@vercel/blob';

const derive = promisify(scrypt);
async function authorized(req) {
  const [salt, hash] = (process.env.ADMIN_KEY_HASH || '').split(':');
  const key = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!key || !salt || !hash) return false;
  const actual = await derive(key, salt, 32, {N:32768, maxmem:67108864});
  const expected = Buffer.from(hash, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const pattern = /^photos\/(\d{13}-[a-f0-9-]{36})_([A-Za-z0-9_-]+)\.(webp|jpg)$/;
async function library() {
  const photos = [];
  let cursor;
  do {
    const page = await list({prefix:'photos/', cursor});
    for (const {url, pathname} of page.blobs) {
      const match = pathname.match(pattern);
      if (!match) continue;
      const [,id,encoded,ext] = match;
      const [title,settings,vertical] = JSON.parse(Buffer.from(encoded,'base64url').toString());
      photos.push({pathname,title,settings,vertical,url,thumb:new URL('/small/'+id+'.'+ext,url).href});
    }
    cursor = page.cursor;
  } while (cursor);
  return photos.sort((a,b) => a.pathname.localeCompare(b.pathname));
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  try {
    if (req.method === 'GET') {
      if (!req.headers.authorization) res.setHeader('Vercel-CDN-Cache-Control','max-age=15');
      return res.json(await library());
    }
    if (!(await authorized(req))) return res.status(401).json({error:'Check your password.'});
    const body = req.body || {};
    if (req.method === 'POST' && body.action === 'login') return res.json({ok:true});
    if (req.method === 'DELETE') {
      const match = String(body.pathname).match(pattern);
      if (!match) return res.status(400).json({error:'Invalid photo.'});
      await del([match[0],'small/'+match[1]+'.'+match[3]]);
      return res.json({ok:true});
    }
    if (req.method !== 'POST') return res.status(405).end();
    const {title,settings,vertical,image,thumb} = body;
    const files = [image,thumb].map(value=>Buffer.from(String(value),'base64'));
    const jpeg = files.every(b=>b[0]===255 && b[1]===216 && b[2]===255);
    const webp = files.every(b=>b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP');
    if ((!jpeg && !webp) || typeof title!=='string' || !title.trim() || title.length>80 ||
        typeof settings!=='string' || settings.length>60 || body.peopleFree!==true) {
      return res.status(400).json({error:'Check the photo, title and confirmation.'});
    }
    const id = Date.now()+'-'+randomUUID();
    const metadata = Buffer.from(JSON.stringify([title.trim(),settings.trim(),!!vertical])).toString('base64url');
    const ext = jpeg?'jpg':'webp';
    const options = {access:'public',addRandomSuffix:false,contentType:jpeg?'image/jpeg':'image/webp'};
    const small = await put('small/'+id+'.'+ext,files[1],options);
    try {
      await put('photos/'+id+'_'+metadata+'.'+ext,files[0],options);
    } catch (error) {
      await del(small.url);
      throw error;
    }
    return res.status(201).json({ok:true});
  } catch (error) {
    console.error(error.name,error.message);
    return res.status(503).json({error:'Storage unavailable. Refresh and try again.'});
  }
}
