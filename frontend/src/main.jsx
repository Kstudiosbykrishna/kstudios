import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LockKeyhole, Heart, Camera, Plus, LogOut, Upload, Copy,
  ExternalLink, Trash2, Download, ArrowLeft, Instagram,
  Mail, Phone, MapPin, CalendarDays
} from 'lucide-react';
import './style.css';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');

const EVENTS = [
  ['haldi', 'Haldi', 'A little sunshine, colour & laughter.'],
  ['pre-wedding', 'Pre-wedding', 'The quiet magic before forever.'],
  ['reception', 'Reception', 'An evening dressed in celebration.'],
  ['wedding', 'Wedding', 'The day two hearts became home.']
];

const req = async (path, { token, ...opts } = {}) => {
  const response = await fetch(API + path, {
    ...opts,
    headers: {
      ...(opts?.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : typeof data.error === 'string'
          ? data.error
          : 'Something went wrong. Please try again.'
    );
  }

  return data;
};

function App() {
  const path = location.pathname.split('/').filter(Boolean);

  if (path[0] === 'admin') return <Admin />;
  if (path[0] === 'memories' && path[1]) return <Gallery slug={path[1]} />;

  return <Landing />;
}

function Brand() {
  return <a className="brand" href="/">K<span>✦</span> STUDIOS</a>;
}

function Landing() {
  return (
    <main className="landing">
      <nav>
        <Brand />
        <a href="/admin" className="navlink">Photographer login</a>
      </nav>

      <section className="landinghero">
        <div className="hero-copy">
          <p className="eyebrow">WEDDING STORIES · KEPT FOREVER</p>
          <h1>Every moment,<br /><i>a memory.</i></h1>
          <p className="lead">Every memory, forever.</p>
          <p className="intro">
            A little corner of the internet for your biggest, most beautiful
            moments. Thoughtfully captured and lovingly remembered.
          </p>
          <a className="goldbtn" href="/admin">
            Enter studio <span>↗</span>
          </a>
        </div>

        <div className="hero-photo">
          <div className="photo-note">A story written in two hearts</div>
        </div>
      </section>

      <section className="landingbottom">
        <span>LOVE, IN EVERY FRAME</span>
        <span>✦</span>
        <span>MEMORIES MADE PERSONAL</span>
      </section>
    </main>
  );
}

function Admin() {
  const [token, setToken] = useState(localStorage.getItem('ks-token') || '');
  const [couples, setCouples] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    bride_name: '',
    groom_name: '',
    wedding_date: '',
    location: '',
    story: '',
    slug: '',
    gallery_password: ''
  });

  const load = async () => {
    try {
      const data = await req('/api/admin/couples', { token });
      setCouples(data.couples || []);
    } catch (e) {
      setErr(e.message);
      setToken('');
      localStorage.removeItem('ks-token');
    }
  };

  useEffect(() => {
    if (token) load();
  }, [token]);

  const login = async e => {
    e.preventDefault();
    setErr('');

    try {
      const data = await req('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: e.target.email.value,
          password: e.target.password.value
        })
      });

      localStorage.setItem('ks-token', data.access_token);
      setToken(data.access_token);
    } catch (e) {
      setErr(e.message);
    }
  };

  const open = async id => {
    try {
      setErr('');
      setSelected(id);

      const data = await req(`/api/admin/couples/${id}`, { token });
      setDetail(data);
    } catch (e) {
      setErr(e.message);
      setSelected(null);
      setDetail(null);
    }
  };

  // Publish gallery. HTTPS validation remains active in the backend.
  const publish = async () => {
    try {
      setErr('');

      await req(`/api/admin/couples/${selected}/publish`, {
        token,
        method: 'POST'
      });

      await open(selected);
      await load();

      setErr('Gallery published successfully! ✨');

    } catch (e) {
      if (e.message.includes('PUBLIC_SITE_URL must use HTTPS')) {
        setErr(
          'Your gallery is safely saved as a draft! ✨ Publishing will be available once K_Studios is deployed to its secure website address.'
        );
      } else {
        setErr(e.message);
      }
    }
  };

  const create = async e => {
    e.preventDefault();
    setBusy(true);
    setErr('');

    try {
      const data = await req('/api/admin/couples', {
        token,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      setForm({
        bride_name: '',
        groom_name: '',
        wedding_date: '',
        location: '',
        story: '',
        slug: '',
        gallery_password: ''
      });

      await load();
      await open(data.couple.id);

    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const patch = async changes => {
    try {
      setErr('');

      await req(`/api/admin/couples/${selected}`, {
        token,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes)
      });

      await open(selected);
      await load();

      setErr('Couple details saved successfully! ✨');
    } catch (e) {
      setErr(e.message);
    }
  };

  // Photo upload with validation and loading-state cleanup.
  const upload = async e => {
    const input = e.currentTarget;
    const files = Array.from(input.files || []);

    if (!files.length) return;

    const MAX_SIZE = 10 * 1024 * 1024;
    const MAX_FILES = 20;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (files.length > MAX_FILES) {
      alert('Please select a maximum of 20 photographs at a time.');
      input.value = '';
      return;
    }

    const invalidFiles = files.filter(
      file => !allowedTypes.includes(file.type)
    );

    if (invalidFiles.length) {
      alert('Only JPG, PNG and WebP photographs are supported.');
      input.value = '';
      return;
    }

    const oversized = files.filter(file => file.size > MAX_SIZE);

    if (oversized.length) {
      const names = oversized.map(file =>
        `${file.name} (${(file.size / 1048576).toFixed(2)} MB)`
      ).join('\n');

      alert(
        'Some photographs are too large:\n\n' +
        names +
        '\n\nMaximum allowed size: 10 MB per photo.'
      );

      input.value = '';
      return;
    }

    const data = new FormData();
    data.append('event', input.dataset.event);
    files.forEach(file => data.append('files', file));

    try {
      setErr('');
      setBusy(true);

      await req(`/api/admin/couples/${selected}/photos`, {
        token,
        method: 'POST',
        body: data
      });

      await open(selected);
      await load();

      alert(`${files.length} photograph(s) uploaded successfully! ✨`);

    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
      input.value = '';
    }
  };

  const deletePhoto = async photoId => {
    if (!confirm('Delete this photo?')) return;

    try {
      setErr('');

      await req(`/api/admin/photos/${photoId}`, {
        token,
        method: 'DELETE'
      });

      await open(selected);
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };

  const unpublish = async () => {
    try {
      setErr('');

      await req(`/api/admin/couples/${selected}/unpublish`, {
        token,
        method: 'POST'
      });

      await open(selected);
      await load();

      setErr('Gallery unpublished successfully.');
    } catch (e) {
      setErr(e.message);
    }
  };

  if (!token) {
    return (
      <div className="loginpage">
        <Brand />

        <form className="loginbox" onSubmit={login}>
          <p className="eyebrow">THE STUDIO DOOR</p>
          <h1>Welcome <i>back.</i></h1>
          <p>Sign in to curate your couples’ little worlds.</p>

          <label>
            Email
            <input name="email" type="email" required />
          </label>

          <label>
            Password
            <input name="password" type="password" required />
          </label>

          <button className="goldbtn">
            Sign in <span>↗</span>
          </button>

          {err && <p className="error">{err}</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="admin">
      <aside>
        <Brand />
        <p className="eyebrow">PHOTOGRAPHER SPACE</p>

        <button className="sideactive">♡ Couples & galleries</button>

        <div className="sidefoot">
          <span>Every moment, a memory.</span>

          <button
            className="textbtn"
            onClick={() => {
              localStorage.removeItem('ks-token');
              setToken('');
              setSelected(null);
              setDetail(null);
            }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <main className="adminmain">
        <header>
          <div>
            <p className="eyebrow">YOUR PRIVATE WORKSPACE</p>
            <h1>Wedding <i>stories</i></h1>
          </div>

          <span className="count">{couples.length} couples</span>
        </header>

        {err && (
          <div className="notice">
            {err}
            <button onClick={() => setErr('')}>×</button>
          </div>
        )}

        {selected && detail ? (
          <>
            <button
              className="back"
              onClick={() => {
                setSelected(null);
                setDetail(null);
                setErr('');
              }}
            >
              <ArrowLeft size={16} /> All couples
            </button>

            <div className="editorhead">
              <div>
                <p className="eyebrow">COUPLE GALLERY</p>
                <h2>
                  {detail.couple.bride_name} & {detail.couple.groom_name}
                </h2>
                <p>
                  {detail.couple.location} ·
                  {' '}{detail.couple.wedding_date || 'Date to be confirmed'}
                </p>
              </div>

              <span className={detail.couple.published ? 'status published' : 'status'}>
                {detail.couple.published ? 'Published' : 'Draft'}
              </span>
            </div>

            <div className="panel">
              <h3>Share their story</h3>

              <p className="muted">
                Publish when the gallery is ready. The public link uses your deployed website address.
              </p>

              <div className="shareline">
                <code>{detail.share_url || 'Configure PUBLIC_SITE_URL first'}</code>

                <button
                  className="smallbtn"
                  disabled={!detail.share_url}
                  onClick={() => navigator.clipboard.writeText(detail.share_url)}
                >
                  <Copy size={15} /> Copy
                </button>
              </div>

              <div className="actions">
                <button className="goldbtn" onClick={publish} disabled={busy}>
                  Publish gallery
                </button>

                <button className="outlinebtn" onClick={unpublish} disabled={busy}>
                  Unpublish
                </button>
              </div>
            </div>

            <div className="panel">
              <h3>Couple details</h3>

              <div className="editgrid">
                {['bride_name', 'groom_name', 'wedding_date', 'location', 'slug'].map(key => (
                  <label key={key}>
                    {key.replace('_', ' ')}
                    <input
                      defaultValue={detail.couple[key] || ''}
                      id={'edit-' + key}
                    />
                  </label>
                ))}

                <label className="wide">
                  Story / studio message
                  <textarea
                    id="edit-story"
                    defaultValue={detail.couple.story || ''}
                  />
                </label>

                <label>
                  Change gallery password
                  <input
                    id="edit-password"
                    type="password"
                    placeholder="Leave blank to keep current"
                  />
                </label>
              </div>

              <button
                className="goldbtn"
                onClick={() => {
                  const changes = Object.fromEntries(
                    [
                      'bride_name',
                      'groom_name',
                      'wedding_date',
                      'location',
                      'slug',
                      'story',
                      'gallery_password'
                    ]
                      .map(key => [
                        key,
                        document.getElementById('edit-' + key).value
                      ])
                      .filter(([key, value]) =>
                        key !== 'gallery_password' || value
                      )
                  );

                  patch(changes);
                }}
              >
                Save details
              </button>
            </div>

            <div className="panel">
              <h3>Photographs by event</h3>

              <div className="upload-guide">
                <h4>✧ A little photo upload guide</h4>
                <p>For the most beautiful gallery experience, we recommend:</p>

                <ul>
                  <li><strong>Recommended dimensions:</strong> 1600–2400 px wide</li>
                  <li><strong>Ideal file size:</strong> 1–5 MB per photo</li>
                  <li><strong>Maximum file size:</strong> 10 MB per photo</li>
                  <li><strong>Batch limit:</strong> 20 photos at a time</li>
                  <li><strong>Supported formats:</strong> JPG, PNG and WebP</li>
                </ul>

                <p>Tip: Use high-quality original photographs. Avoid excessive compression.</p>
              </div>

              {EVENTS.map(([key, label, sub]) => (
                <section className="eventadmin" key={key}>
                  <div>
                    <h4>{label}</h4>
                    <p className="muted">
                      {detail.photos.filter(photo => photo.event === key).length}
                      {' '}photographs · {sub}
                    </p>
                  </div>

                  <label className="uploadbtn">
                    <Upload size={15} /> Add photos

                    <input
                      hidden
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      data-event={key}
                      onChange={upload}
                      disabled={busy}
                    />
                  </label>

                  <div className="thumbs">
                    {detail.photos
                      .filter(photo => photo.event === key)
                      .map(photo => (
                        <div className="thumb" key={photo.id}>
                          <img src={photo.signed_url} alt={label} />

                          <button
                            title="Delete photo"
                            onClick={() => deletePhoto(photo.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="panel createpanel">
              <h3><Plus size={18} /> Create a couple gallery</h3>

              <form onSubmit={create}>
                <div className="editgrid">
                  {[
                    ['bride_name', 'Bride’s name'],
                    ['groom_name', 'Groom’s name'],
                    ['wedding_date', 'Wedding date'],
                    ['location', 'Place / venue'],
                    ['slug', 'Personal link name'],
                    ['gallery_password', 'Gallery password']
                  ].map(([key, label]) => (
                    <label key={key}>
                      {label}

                      <input
                        required={
                          key === 'bride_name' ||
                          key === 'groom_name' ||
                          key === 'gallery_password'
                        }
                        type={
                          key === 'gallery_password'
                            ? 'password'
                            : key === 'wedding_date'
                              ? 'date'
                              : 'text'
                        }
                        value={form[key]}
                        onChange={e =>
                          setForm({ ...form, [key]: e.target.value })
                        }
                      />
                    </label>
                  ))}

                  <label className="wide">
                    A message from the studio

                    <textarea
                      value={form.story}
                      onChange={e =>
                        setForm({ ...form, story: e.target.value })
                      }
                      placeholder="A little note about preserving their memories…"
                    />
                  </label>
                </div>

                <button className="goldbtn" disabled={busy}>
                  {busy ? 'Creating gallery...' : 'Create private gallery'}
                </button>
              </form>
            </div>

            <div className="couplelist">
              {couples.map(couple => (
                <button
                  className="couplerow"
                  key={couple.id}
                  onClick={() => open(couple.id)}
                >
                  <div className="avatar">
                    {couple.bride_name?.[0]}♡{couple.groom_name?.[0]}
                  </div>

                  <div className="coupleinfo">
                    <b>{couple.bride_name} & {couple.groom_name}</b>
                    <span>
                      {couple.wedding_date || 'Date not set'} ·
                      {' '}{couple.location || 'Location not set'}
                    </span>
                  </div>

                  <span className="muted">
                    {couple.photo_count || 0} photos
                  </span>

                  <span className={couple.published ? 'status published' : 'status'}>
                    {couple.published ? 'Live' : 'Draft'}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Gallery({ slug }) {
  const [pass, setPass] = useState('');
  const [token, setToken] = useState(
    sessionStorage.getItem('ks-gallery-' + slug) || ''
  );
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [light, setLight] = useState(null);
  const [studio, setStudio] = useState({});

  useEffect(() => {
    req('/api/public/config')
      .then(data => setStudio(data.studio || {}))
      .catch(() => {});
  }, []);

  const load = async galleryToken => {
    try {
      const result = await req(`/api/public/couples/${slug}`, {
        headers: { 'X-Gallery-Token': galleryToken }
      });

      setData(result);
      setToken(galleryToken);
      sessionStorage.setItem('ks-gallery-' + slug, galleryToken);
      setError('');
    } catch (e) {
      setError(e.message);
      setToken('');
      sessionStorage.removeItem('ks-gallery-' + slug);
    }
  };

  useEffect(() => {
    if (token) load(token);
  }, []);

  const unlock = async e => {
    e.preventDefault();
    setError('');

    try {
      const result = await req(`/api/public/couples/${slug}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pass })
      });

      await load(result.access_token);
    } catch (e) {
      setError(e.message);
    }
  };

  if (!data) {
    return (
      <main className="gate">
        <Brand />

        <div className="gatebox">
          <div className="heartseal">♡</div>
          <p className="eyebrow">A PRIVATE LITTLE WORLD</p>
          <h1>Give me your <i>love key,</i> please.</h1>

          <p>
            A little secret awaits. Enter the password shared with you
            to open these memories.
          </p>

          <form onSubmit={unlock}>
            <input
              type="password"
              placeholder="Your love key"
              value={pass}
              onChange={e => setPass(e.target.value)}
              required
            />

            <button className="goldbtn">
              Unlock our memories <span>♡</span>
            </button>
          </form>

          {error && <p className="error">{error}</p>}
        </div>

        <span className="gatefoot">MADE WITH LOVE BY K✦ STUDIOS</span>
      </main>
    );
  }

  const couple = data.couple;

  return (
    <main className="memories">
      <nav>
        <Brand />
        <span className="eyebrow">A STORY TO KEEP</span>
      </nav>

      <section
        className="memoryhero"
        style={
          data.cover_url
            ? {
                backgroundImage:
                  `linear-gradient(0deg,rgba(35,19,29,.65),rgba(35,19,29,.12)),url(${data.cover_url})`
              }
            : {}
        }
      >
        <p className="eyebrow">THE BEGINNING OF FOREVER</p>

        <h1>
          {couple.bride_name} <i>&</i><br />
          {couple.groom_name}
        </h1>

        <p>
          {couple.wedding_date || ''}
          {couple.location ? ` · ${couple.location}` : ''}
        </p>
      </section>

      <section className="story">
        <span className="eyebrow">A NOTE FROM THE STUDIO</span>

        <h2>
          Some moments deserve<br />
          <i>to live forever.</i>
        </h2>

        <p>
          {couple.story ||
            'Thank you for letting us be a part of your beautiful story. We hope these photographs bring you back to every smile, every embrace and every little moment worth keeping.'}
        </p>

        <span className="goldline">✦</span>
      </section>

      <section className="events">
        <p className="eyebrow">THE CELEBRATION</p>
        <h2>Our treasured <i>chapters</i></h2>

        {EVENTS.map(([key, label, sub]) => {
          const photos = data.photos.filter(photo => photo.event === key);

          return (
            <section className="eventsection" key={key}>
              <div className="eventtitle">
                <div>
                  <h3>{label}</h3>
                  <p>{sub}</p>
                </div>

                <span>
                  {String(photos.length).padStart(2, '0')} PHOTOS
                </span>
              </div>

              <div className="photogrid">
                {photos.slice(0, 8).map(photo => (
                  <button
                    key={photo.id}
                    onClick={() => setLight(photo)}
                  >
                    <img src={photo.url} alt={label} />
                  </button>
                ))}
              </div>

              {photos.length > 8 && (
                <details className="morephotos">
                  <summary>View all {photos.length} photographs</summary>

                  <div className="photogrid">
                    {photos.slice(8).map(photo => (
                      <button
                        key={photo.id}
                        onClick={() => setLight(photo)}
                      >
                        <img src={photo.url} alt={label} />
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </section>

      <footer className="sitefooter">
        <Brand />

        <p>
          Every moment, a memory.<br />
          Every memory, forever.
        </p>

        <div className="contact">
          {studio.whatsapp && (
            <a href={`https://wa.me/${String(studio.whatsapp).replace(/\D/g, '')}`}>
              WhatsApp
            </a>
          )}

          {studio.instagram && (
            <a href={studio.instagram}>
              <Instagram size={16} /> Instagram
            </a>
          )}

          {studio.email && (
            <a href={`mailto:${studio.email}`}>
              <Mail size={16} /> Email
            </a>
          )}

          {studio.phone && (
            <a href={`tel:${studio.phone}`}>
              <Phone size={16} /> Call
            </a>
          )}
        </div>

        <small>© K_Studios · Captured with love</small>
      </footer>

      {light && (
        <div className="lightbox" onClick={() => setLight(null)}>
          <button className="close">×</button>

          <img
            src={light.url}
            alt="Selected wedding photograph"
            onClick={e => e.stopPropagation()}
          />

          <a
            href={light.url}
            download
            onClick={e => e.stopPropagation()}
          >
            <Download size={17} /> Download photograph
          </a>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
