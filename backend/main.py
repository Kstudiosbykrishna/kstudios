
from dotenv import load_dotenv
load_dotenv()

import os, re, uuid, secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import FastAPI, HTTPException, Depends, Header, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field
from supabase import create_client, Client
from passlib.context import CryptContext
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired

SUPABASE_URL=os.environ['SUPABASE_URL'].rstrip('/')
SUPABASE_ANON_KEY=os.environ['SUPABASE_ANON_KEY']
SUPABASE_SERVICE_ROLE_KEY=os.environ['SUPABASE_SERVICE_ROLE_KEY']
PUBLIC_SITE_URL=os.environ.get('PUBLIC_SITE_URL','').rstrip('/')
SESSION_SECRET=os.environ['SESSION_SECRET']
BUCKET=os.environ.get('SUPABASE_BUCKET','gallery-photos')
admin_client=create_client(SUPABASE_URL,SUPABASE_ANON_KEY)
db: Client=create_client(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY)
pwd=CryptContext(schemes=['bcrypt'],deprecated='auto')
signer=URLSafeTimedSerializer(SESSION_SECRET,salt='kstudios-gallery-v1')
EVENTS={'haldi','pre-wedding','wedding','reception'}
app=FastAPI(title='K_Studios API',version='1.0.0')
origins=[x.strip() for x in os.environ.get('CORS_ORIGINS','http://localhost:5173').split(',') if x.strip()]
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_credentials=True,allow_methods=['*'],allow_headers=['*'])

class Login(BaseModel): email:str; password:str
class CoupleIn(BaseModel):
    bride_name:str=Field(min_length=1,max_length=100); groom_name:str=Field(min_length=1,max_length=100)
    wedding_date:Optional[str]=None; location:str=''; story:str=''; slug:Optional[str]=None
    gallery_password:Optional[str]=None
class CouplePatch(BaseModel):
    bride_name:Optional[str]=None; groom_name:Optional[str]=None; wedding_date:Optional[str]=None
    location:Optional[str]=None; story:Optional[str]=None; slug:Optional[str]=None
    gallery_password:Optional[str]=None; cover_photo_path:Optional[str]=None
class Unlock(BaseModel): password:str
class PhotoPatch(BaseModel): event:Optional[str]=None; caption:Optional[str]=None; sort_order:Optional[int]=None

async def admin_user(authorization:Optional[str]=Header(default=None)):
    if not authorization or not authorization.startswith('Bearer '): raise HTTPException(401,'Sign in required')
    token=authorization[7:]
    try: user=admin_client.auth.get_user(token).user
    except Exception: raise HTTPException(401,'Session expired; sign in again')
    profile=db.table('admin_profiles').select('role').eq('user_id',user.id).maybe_single().execute().data
    if not profile or profile.get('role')!='admin': raise HTTPException(403,'Admin access required')
    return user

def slugify(s):
    value=re.sub(r'[^a-z0-9]+','-',(s or '').lower()).strip('-')[:70]
    return value or uuid.uuid4().hex[:10]


def couple_by_slug(slug):
    response = (
        db.table('couples')
        .select('*')
        .eq('slug', slug)
        .eq('published', True)
        .limit(1)
        .execute()
    )

    rows = response.data or []

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="This wedding page is not published or the link is incorrect."
        )

    return rows[0]


def require_gallery(slug, token:Optional[str]):
    if not token: raise HTTPException(401,'Enter the gallery password to continue.')
    try: data=signer.loads(token,max_age=60*60*24*14)
    except (BadSignature,SignatureExpired): raise HTTPException(401,'Please unlock this gallery again.')
    if data.get('slug')!=slug: raise HTTPException(403,'Gallery access denied.')
    return data

def public_couple(c):
    return {k:c.get(k) for k in ['id','slug','bride_name','groom_name','wedding_date','location','story','cover_photo_path']}

@app.get('/health')
def health(): return {'ok':True,'service':'kstudios-api'}


@app.post('/api/auth/login')
def login(payload: Login):
    import logging
    logger = logging.getLogger("uvicorn.error")

    try:
        session = admin_client.auth.sign_in_with_password({
            'email': payload.email,
            'password': payload.password
        })
    except Exception:
        logger.exception("K_STUDIOS: Supabase sign-in failed")
        raise HTTPException(
            status_code=401,
            detail="Supabase sign-in failed. Check backend logs."
        )
    try:
        user = session.user

        if not user:
            raise ValueError("Supabase returned no user.")

        profile_response = (
            db.table('admin_profiles')
            .select('role')
            .eq('user_id', user.id)
            .maybe_single()
            .execute()
        )

        profile = profile_response.data


    except Exception as exc:
        print(
            "K_STUDIOS ADMIN PROFILE ERROR:",
            repr(exc),
            flush=True
        )
        raise HTTPException(
            status_code=500,
            detail="Admin profile lookup failed. Check backend logs."
        )


     
    if not profile or profile.get('role') != 'admin':
        raise HTTPException(
            status_code=403,
            detail="This account is not a K_Studios administrator."
        )

    if not session.session:
        raise HTTPException(
            status_code=500,
            detail="Supabase did not return a login session."
        )

    return {
        'access_token': session.session.access_token,
        'expires_at': session.session.expires_at,
        'user': {'email': user.email}
    }

@app.get('/api/admin/me')
def me(user=Depends(admin_user)): return {'authenticated':True,'email':user.email}

@app.get('/api/admin/couples')
def list_couples(user=Depends(admin_user)):
    rows=db.table('couples').select('*').order('updated_at',desc=True).execute().data or []
    photos=db.table('photos').select('couple_id,event').execute().data or []
    for c in rows:
        related=[p for p in photos if p['couple_id']==c['id']]
        c['photo_count']=len(related); c['event_counts']={e:sum(1 for p in related if p['event']==e) for e in EVENTS}
        c.pop('gallery_password_hash',None)
    return {'couples':rows}

@app.post('/api/admin/couples')
def create_couple(payload:CoupleIn,user=Depends(admin_user)):
    if not payload.gallery_password or len(payload.gallery_password)<6: raise HTTPException(400,'Gallery password must be at least 6 characters.')
    slug=slugify(payload.slug or f"{payload.bride_name}-{payload.groom_name}")
    existing = (
        db.table('couples')
        .select('id')
        .eq('slug', slug)
        .limit(1)
        .execute()
    )

    if existing.data:
     raise HTTPException(
        status_code=409,
        detail="That link name is already in use."
        )
    row={'bride_name':payload.bride_name.strip(),'groom_name':payload.groom_name.strip(),'wedding_date':payload.wedding_date or None,'location':payload.location,'story':payload.story,'slug':slug,'gallery_password_hash':pwd.hash(payload.gallery_password),'published':False}
    result=db.table('couples').insert(row).execute().data[0]
    return {'couple':{k:result.get(k) for k in ['id','slug','bride_name','groom_name','wedding_date','location','story','published']}}

@app.get('/api/admin/couples/{couple_id}')
def get_couple(couple_id:str,user=Depends(admin_user)):
    c=db.table('couples').select('*').eq('id',couple_id).single().execute().data
    photos=db.table('photos').select('*').eq('couple_id',couple_id).order('sort_order').execute().data or []
    c.pop('gallery_password_hash',None)
    for p in photos: p['signed_url']=db.storage.from_(BUCKET).create_signed_url(p['storage_path'],3600).get('signedURL')
    return {'couple':c,'photos':photos,'share_url':f'{PUBLIC_SITE_URL}/memories/{c["slug"]}' if PUBLIC_SITE_URL else None}

@app.patch('/api/admin/couples/{couple_id}')
def update_couple(couple_id:str,payload:CouplePatch,user=Depends(admin_user)):
    changes=payload.model_dump(exclude_unset=True)
    if 'gallery_password' in changes:
        value=changes.pop('gallery_password')
        if value:
            if len(value)<6: raise HTTPException(400,'Password must be at least 6 characters.')
            changes['gallery_password_hash']=pwd.hash(value)
    if 'slug' in changes: changes['slug']=slugify(changes['slug'])
    if not changes: return {'ok':True}
    changes['updated_at']=datetime.now(timezone.utc).isoformat()
    db.table('couples').update(changes).eq('id',couple_id).execute()
    return {'ok':True}

@app.post('/api/admin/couples/{couple_id}/publish')
def publish(couple_id:str,user=Depends(admin_user)):
    if not PUBLIC_SITE_URL: raise HTTPException(400,'Set PUBLIC_SITE_URL to the deployed HTTPS website before publishing.')
    if not PUBLIC_SITE_URL.startswith('https://'): raise HTTPException(400,'PUBLIC_SITE_URL must use HTTPS.')
    db.table('couples').update({'published':True,'updated_at':datetime.now(timezone.utc).isoformat()}).eq('id',couple_id).execute()
    return {'published':True,'share_url':f'{PUBLIC_SITE_URL}/memories/{db.table("couples").select("slug").eq("id",couple_id).single().execute().data["slug"]}'}

@app.post('/api/admin/couples/{couple_id}/unpublish')
def unpublish(couple_id:str,user=Depends(admin_user)):
    db.table('couples').update({'published':False}).eq('id',couple_id).execute(); return {'published':False}

@app.delete('/api/admin/couples/{couple_id}')
def delete_couple(couple_id:str,user=Depends(admin_user)):
    photos=db.table('photos').select('storage_path').eq('couple_id',couple_id).execute().data or []
    if photos: db.storage.from_(BUCKET).remove([p['storage_path'] for p in photos])
    db.table('couples').delete().eq('id',couple_id).execute(); return {'ok':True}

@app.post('/api/admin/couples/{couple_id}/photos')
async def upload_photos(couple_id:str,event:str=Form(...),files:list[UploadFile]=File(...),user=Depends(admin_user)):
    if event not in EVENTS: raise HTTPException(400,'Unknown event.')
    c=db.table('couples').select('id').eq('id',couple_id).maybe_single().execute().data
    if not c: raise HTTPException(404,'Couple not found.')
    if len(files)>20: raise HTTPException(400,'Upload up to 20 images at a time.')
    created=[]
    for f in files:
        if f.content_type not in {'image/jpeg','image/png','image/webp'}: raise HTTPException(415,'Only JPG, PNG and WebP images are supported.')
        content=await f.read()
        MAX_IMAGE_SIZE = 10 * 1024 * 1024

        if len(content) > MAX_IMAGE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Image too large! Each photograph must be 10 MB or smaller. Please compress the image and try again.")
        
        ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.content_type]
        path=f'{couple_id}/{event}/{uuid.uuid4().hex}.{ext}'
        db.storage.from_(BUCKET).upload(path,content,{'content-type':f.content_type,'upsert':'false'})
        row=db.table('photos').insert({'couple_id':couple_id,'event':event,'storage_path':path,'original_name':f.filename or 'photo','sort_order':0}).execute().data[0]
        created.append(row)
    return {'photos':created}

@app.patch('/api/admin/photos/{photo_id}')
def update_photo(photo_id:str,payload:PhotoPatch,user=Depends(admin_user)):
    changes=payload.model_dump(exclude_unset=True)
    if changes.get('event') and changes['event'] not in EVENTS: raise HTTPException(400,'Unknown event.')
    db.table('photos').update(changes).eq('id',photo_id).execute(); return {'ok':True}

@app.delete('/api/admin/photos/{photo_id}')
def delete_photo(photo_id:str,user=Depends(admin_user)):
    p=db.table('photos').select('storage_path').eq('id',photo_id).single().execute().data
    db.storage.from_(BUCKET).remove([p['storage_path']]); db.table('photos').delete().eq('id',photo_id).execute(); return {'ok':True}

@app.post('/api/public/couples/{slug}/unlock')
def unlock(slug:str,payload:Unlock):
    c=couple_by_slug(slug)
    if not pwd.verify(payload.password,c['gallery_password_hash']): raise HTTPException(401,'That love key does not match. Please try again.')
    token=signer.dumps({'slug':slug,'couple_id':c['id']})
    return {'access_token':token,'couple':public_couple(c)}

@app.get('/api/public/couples/{slug}')
def public_gallery(slug:str,x_gallery_token:Optional[str]=Header(default=None)):
    token=require_gallery(slug,x_gallery_token); c=couple_by_slug(slug)
    photos=db.table('photos').select('id,event,caption,sort_order,storage_path').eq('couple_id',c['id']).order('sort_order').execute().data or []
    result=[]
    for p in photos:
        signed=db.storage.from_(BUCKET).create_signed_url(p['storage_path'],3600).get('signedURL')
        result.append({k:p.get(k) for k in ['id','event','caption','sort_order']}|{'url':signed})
    cover=None
    if c.get('cover_photo_path'): cover=db.storage.from_(BUCKET).create_signed_url(c['cover_photo_path'],3600).get('signedURL')
    return {'couple':public_couple(c),'photos':result,'cover_url':cover}

@app.get('/api/public/config')
def public_config(): return {'studio':db.table('studio_settings').select('whatsapp,instagram,email,phone,tagline,message').eq('id',1).maybe_single().execute().data or {}}
