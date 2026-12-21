"use client";

import { useRef, useState } from "react";
import { youtubeId, youtubeThumbnail } from "@/lib/youtube";

type Overview = { eyebrow: string; headingMain: string; headingAccent: string; lead: string; body: string; signoff: string; signoffNote: string; imageUrl: string };
type Photos = { learning: string; collageOne: string; collageTwo: string; collageThree: string };
type Slide = { id: string; imageUrl: string; altText: string; eyebrow: string | null; headline: string; caption: string | null; sortOrder: number; active: boolean };
type Notice = { id: string; campusId: string | null; imageUrl: string | null; title: string; body: string; published: boolean; createdAt: string };
type EventItem = { id: string; campusId: string | null; imageUrl: string | null; title: string; summary: string; startsAt: string; location: string | null; published: boolean };
type GalleryEntry = { type: "image" | "video"; url: string; caption: string };
type CampusOption = { id: string; slug: string; name: string };
export type WebsiteManagerProps = {
  logoUrl: string; overview: Overview; photos: Photos; campusImages: Record<string, string>; academicsImages: Record<string, string>;
  gallery: GalleryEntry[]; slides: Slide[]; announcements: Notice[]; events: EventItem[]; campuses: CampusOption[];
};

async function api<T>(url: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const result = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? "That change could not be saved.");
  return result;
}

function ImageField({ label, value, onChange, folder, logo = false, hint, emptyLabel = "Default image", removeLabel = "Use default" }: { label: string; value: string; onChange: (url: string) => void; folder: string; logo?: boolean; hint?: string; emptyLabel?: string; removeLabel?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    if (file.size > 4 * 1024 * 1024) { setError("Choose an image of 4 MB or less."); return; }
    setBusy(true);
    try {
      const form = new FormData(); form.set("file", file); form.set("folder", folder);
      const response = await fetch("/api/admin/media", { method: "POST", body: form });
      const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error ?? "The image could not be uploaded.");
      onChange(result.url);
    } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : "The image could not be uploaded."); }
    finally { setBusy(false); }
  }
  return (
    <div className="field field--wide">
      <span>{label}</span>
      <div className="image-field">
        <div className={logo ? "image-field__preview image-field__preview--logo" : "image-field__preview"} style={value ? { backgroundImage: `url("${value}")` } : undefined}>{value ? "" : emptyLabel}</div>
        <div className="image-field__actions">
          <div className="image-field__row">
            <button type="button" className="mini-button" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : value ? "Replace image" : "Upload image"}</button>
            {value && <button type="button" className="mini-button mini-button--danger" disabled={busy} onClick={() => onChange("")}>{removeLabel}</button>}
          </div>
          <small>{hint ?? "JPG, PNG or WebP · max 4 MB"}</small>
          {error && <small role="alert" style={{ color: "#84223b" }}>{error}</small>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="student-file-input" aria-label={`Upload ${label}`} onChange={upload} />
      </div>
    </div>
  );
}

function useStatus() {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  async function run(task: () => Promise<string | void>) {
    setBusy(true); setError(""); setMessage("");
    try { const done = await task(); if (done) setMessage(done); } catch (taskError) { setError(taskError instanceof Error ? taskError.message : "That change could not be saved."); } finally { setBusy(false); }
  }
  const banner = <>{message && <p className="workspace-toast" role="status">✓ {message}</p>}{error && <p className="form-error" role="alert">{error}</p>}</>;
  return { busy, run, banner };
}

function IdentityTab({ logoUrl: initialLogo, overview: initialOverview }: { logoUrl: string; overview: Overview }) {
  const [logo, setLogo] = useState(initialLogo);
  const [overview, setOverview] = useState(initialOverview);
  const logoStatus = useStatus(); const overviewStatus = useStatus();
  const set = (field: keyof Overview) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setOverview((current) => ({ ...current, [field]: event.target.value }));
  return <>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />School logo</p><h3>Logo</h3></div>
      <p>Appears in the website header, footer, portal sign-in pages and dashboards. A square or transparent PNG works best.</p>
      {logoStatus.banner}
      <ImageField label="Logo image" value={logo} onChange={setLogo} folder="logo" logo hint="Square PNG with a transparent background · max 4 MB" />
      <div className="student-form-actions"><span /><button type="button" className="button button--burgundy" disabled={logoStatus.busy} onClick={() => void logoStatus.run(async () => { await api("/api/admin/site-content", "PUT", { key: "site.logo", value: { url: logo } }); return logo ? "Logo saved. It now shows across the site." : "Logo removed. The default crest is showing."; })}>{logoStatus.busy ? "Saving…" : "Save logo"}</button></div>
    </section>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />About the school</p><h3>School overview</h3></div>
      <p>This text appears in the “Welcome to Princeton” section of the home page and on the About page.</p>
      {overviewStatus.banner}
      <div className="form-grid">
        <label className="field field--wide"><span>Small heading above the title</span><input value={overview.eyebrow} maxLength={80} onChange={set("eyebrow")} /></label>
        <label className="field"><span>Title — first line</span><input value={overview.headingMain} maxLength={80} onChange={set("headingMain")} /></label>
        <label className="field"><span>Title — highlighted second line</span><input value={overview.headingAccent} maxLength={80} onChange={set("headingAccent")} /></label>
        <label className="field field--wide"><span>Opening paragraph</span><textarea rows={3} value={overview.lead} maxLength={600} onChange={set("lead")} /></label>
        <label className="field field--wide"><span>Second paragraph</span><textarea rows={4} value={overview.body} maxLength={1500} onChange={set("body")} /></label>
        <label className="field"><span>Sign-off name</span><input value={overview.signoff} maxLength={100} onChange={set("signoff")} /></label>
        <label className="field"><span>Sign-off note</span><input value={overview.signoffNote} maxLength={100} onChange={set("signoffNote")} /></label>
        <ImageField label="Overview photo (home page)" value={overview.imageUrl} onChange={(url) => setOverview((current) => ({ ...current, imageUrl: url }))} folder="overview" />
      </div>
      <div className="student-form-actions"><span /><button type="button" className="button button--burgundy" disabled={overviewStatus.busy} onClick={() => void overviewStatus.run(async () => { await api("/api/admin/site-content", "PUT", { key: "site.overview", value: overview }); return "School overview saved."; })}>{overviewStatus.busy ? "Saving…" : "Save overview"}</button></div>
    </section>
  </>;
}

function SlideEditor({ slide, onSaved, onDeleted, onMove }: { slide: Slide; onSaved: (slide: Slide) => void; onDeleted: (id: string) => void; onMove: (direction: -1 | 1) => void }) {
  const [draft, setDraft] = useState(slide);
  const status = useStatus();
  const set = (field: "headline" | "eyebrow" | "caption" | "altText") => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }));
  return <article className={draft.active ? "slide-row" : "slide-row slide-row--off"}>
    <div className="image-field__preview" style={{ backgroundImage: `url("${draft.imageUrl}")`, width: "100%", height: 110 }} />
    <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
      <label className="field"><span>Small heading</span><input value={draft.eyebrow ?? ""} maxLength={80} onChange={set("eyebrow")} /></label>
      <label className="field"><span>Headline <b>*</b></span><input value={draft.headline} maxLength={200} onChange={set("headline")} /></label>
      <label className="field field--wide"><span>Caption</span><textarea rows={2} value={draft.caption ?? ""} maxLength={400} onChange={set("caption")} /></label>
      <label className="field field--wide"><span>Image description (for screen readers)</span><input value={draft.altText} maxLength={180} onChange={set("altText")} /></label>
      <ImageField label="Slide image" value={draft.imageUrl} onChange={(url) => url && setDraft((current) => ({ ...current, imageUrl: url }))} folder="slides" hint="Wide landscape photo, at least 1600 px across · max 4 MB" />
    </div>
    <div className="slide-row__footer">
      <label className="campus-active-toggle"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft((current) => ({ ...current, active: event.target.checked }))} /><span>{draft.active ? "Showing on the home page" : "Hidden"}</span></label>
      <div className="image-field__row">
        <button type="button" className="mini-button" onClick={() => onMove(-1)} aria-label="Move slide earlier">↑</button>
        <button type="button" className="mini-button" onClick={() => onMove(1)} aria-label="Move slide later">↓</button>
        <button type="button" className="mini-button mini-button--danger" disabled={status.busy} onClick={() => { if (window.confirm("Delete this slide?")) void status.run(async () => { await api(`/api/admin/slides?id=${slide.id}`, "DELETE"); onDeleted(slide.id); }); }}>Delete</button>
        <button type="button" className="button button--burgundy" disabled={status.busy} onClick={() => void status.run(async () => { const result = await api<{ slide: Slide }>("/api/admin/slides", "PATCH", { id: slide.id, imageUrl: draft.imageUrl, headline: draft.headline, eyebrow: draft.eyebrow ?? "", caption: draft.caption ?? "", altText: draft.altText, active: draft.active }); onSaved(result.slide); return "Slide saved."; })}>{status.busy ? "Saving…" : "Save slide"}</button>
      </div>
      <div style={{ flexBasis: "100%" }}>{status.banner}</div>
    </div>
  </article>;
}

function ImagesTab({ initialSlides, photos: initialPhotos, campusImages: initialCampusImages, academicsImages: initialAcademics, campuses }: { initialSlides: Slide[]; photos: Photos; campusImages: Record<string, string>; academicsImages: Record<string, string>; campuses: CampusOption[] }) {
  const [slides, setSlides] = useState([...initialSlides].sort((a, b) => a.sortOrder - b.sortOrder));
  const [photos, setPhotos] = useState(initialPhotos);
  const [campusImages, setCampusImages] = useState(initialCampusImages);
  const [academicsImages, setAcademicsImages] = useState(initialAcademics);
  const [fresh, setFresh] = useState({ imageUrl: "", headline: "", eyebrow: "", caption: "" });
  const addStatus = useStatus(); const photoStatus = useStatus(); const orderStatus = useStatus();

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides]; [next[index], next[target]] = [next[target], next[index]];
    const ordered = next.map((slide, position) => ({ ...slide, sortOrder: position + 1 }));
    await orderStatus.run(async () => { await Promise.all(ordered.map((slide) => api("/api/admin/slides", "PATCH", { id: slide.id, sortOrder: slide.sortOrder }))); setSlides(ordered); });
  }

  return <>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Home page banner</p><h3>Hero slides</h3></div>
      <p>The large rotating banner at the top of the home page. If you delete every slide, the original default slides come back automatically.</p>
      {orderStatus.banner}
      <div className="slide-list">{slides.map((slide, index) => <SlideEditor key={slide.id} slide={slide} onSaved={(saved) => setSlides((items) => items.map((item) => item.id === saved.id ? saved : item))} onDeleted={(id) => setSlides((items) => items.filter((item) => item.id !== id))} onMove={(direction) => void move(index, direction)} />)}</div>
      {!slides.length && <p className="site-hint">No custom slides yet — the website is showing its default slides.</p>}
    </section>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />New slide</p><h3>Add a hero slide</h3></div>
      {addStatus.banner}
      <div className="form-grid">
        <ImageField label="Slide image *" value={fresh.imageUrl} onChange={(url) => setFresh((current) => ({ ...current, imageUrl: url }))} folder="slides" hint="Wide landscape photo, at least 1600 px across · max 4 MB" />
        <label className="field"><span>Small heading</span><input value={fresh.eyebrow} maxLength={80} onChange={(event) => setFresh((current) => ({ ...current, eyebrow: event.target.value }))} /></label>
        <label className="field"><span>Headline <b>*</b></span><input value={fresh.headline} maxLength={200} onChange={(event) => setFresh((current) => ({ ...current, headline: event.target.value }))} /></label>
        <label className="field field--wide"><span>Caption</span><textarea rows={2} maxLength={400} value={fresh.caption} onChange={(event) => setFresh((current) => ({ ...current, caption: event.target.value }))} /></label>
      </div>
      <div className="student-form-actions"><span /><button type="button" className="button button--burgundy" disabled={addStatus.busy} onClick={() => void addStatus.run(async () => { const result = await api<{ slide: Slide }>("/api/admin/slides", "POST", { ...fresh, altText: fresh.headline }); setSlides((items) => [...items, result.slide]); setFresh({ imageUrl: "", headline: "", eyebrow: "", caption: "" }); return "Slide added to the home page."; })}>{addStatus.busy ? "Adding…" : "Add slide"}</button></div>
    </section>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Photographs</p><h3>Campus, Academics and other page images</h3></div>
      <p>“Use default” puts the original stock photograph back.</p>
      {photoStatus.banner}
      <div className="photo-grid">
        {campuses.map((campus) => <ImageField key={campus.slug} label={`${campus.name} card photo`} value={campusImages[campus.slug] ?? ""} folder="campuses" onChange={(url) => setCampusImages((current) => ({ ...current, [campus.slug]: url }))} />)}
        {campuses.map((campus) => <ImageField key={`a-${campus.slug}`} label={`Academics page — ${campus.name} photo`} value={academicsImages[campus.slug] ?? ""} folder="campuses" hint="Shown on the large card on the Academics page · max 4 MB" onChange={(url) => setAcademicsImages((current) => ({ ...current, [campus.slug]: url }))} />)}
        <ImageField label="“More than a classroom” photo" value={photos.learning} folder="photos" onChange={(url) => setPhotos((current) => ({ ...current, learning: url }))} />
        <ImageField label="Photo collage — large (left)" value={photos.collageOne} folder="photos" onChange={(url) => setPhotos((current) => ({ ...current, collageOne: url }))} />
        <ImageField label="Photo collage — top right" value={photos.collageTwo} folder="photos" onChange={(url) => setPhotos((current) => ({ ...current, collageTwo: url }))} />
        <ImageField label="Photo collage — bottom right" value={photos.collageThree} folder="photos" onChange={(url) => setPhotos((current) => ({ ...current, collageThree: url }))} />
      </div>
      <div className="student-form-actions"><span /><button type="button" className="button button--burgundy" disabled={photoStatus.busy} onClick={() => void photoStatus.run(async () => { await Promise.all([api("/api/admin/site-content", "PUT", { key: "site.photos", value: photos }), api("/api/admin/site-content", "PUT", { key: "site.campusImages", value: campusImages }), api("/api/admin/site-content", "PUT", { key: "site.academicsImages", value: academicsImages })]); return "Home page photographs saved."; })}>{photoStatus.busy ? "Saving…" : "Save photographs"}</button></div>
    </section>
  </>;
}

const toLocalInput = (iso: string) => { const date = new Date(iso); const pad = (value: number) => String(value).padStart(2, "0"); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`; };
const blankNews = { kind: "announcement" as "announcement" | "event", id: "", imageUrl: "", title: "", body: "", summary: "", location: "", startsAt: "", campusId: "", published: true };

function GalleryTab({ gallery: initial }: { gallery: GalleryEntry[] }) {
  const [items, setItems] = useState(initial);
  const [fresh, setFresh] = useState<GalleryEntry>({ type: "image", url: "", caption: "" });
  const freshId = fresh.type === "video" ? youtubeId(fresh.url) : "";
  const freshReady = fresh.type === "video" ? Boolean(freshId) : Boolean(fresh.url);
  const status = useStatus();
  const save = (next: GalleryEntry[], done: string) => status.run(async () => { await api("/api/admin/site-content", "PUT", { key: "site.gallery", value: { items: next } }); setItems(next); return done; });
  const move = (index: number, direction: -1 | 1) => { const target = index + direction; if (target < 0 || target >= items.length) return; const next = [...items]; [next[index], next[target]] = [next[target], next[index]]; void save(next, "Gallery order saved."); };
  return <section className="site-card">
    <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Photo gallery</p><h3>Gallery photos & videos</h3></div>
    <p>Photos and YouTube videos shown in the Gallery section of the home page (first six) and on the full Gallery page (up to 24). If you remove every photo, the default school photos come back automatically.</p>
    {status.banner}
    <div className="gallery-admin">
      {items.map((item, index) => <article className="gallery-admin__item" key={`${item.url}-${index}`}>
        <div className="image-field__preview" style={{ backgroundImage: `url("${item.type === "video" ? youtubeThumbnail(youtubeId(item.url)) : item.url}")`, width: "100%", height: 110 }}>{item.type === "video" ? <span className="gallery-admin__badge">▶ Video</span> : ""}</div>
        <input aria-label={`Caption for photo ${index + 1}`} value={item.caption} maxLength={120} placeholder="Caption (optional)" onChange={(event) => setItems((current) => current.map((entry, position) => (position === index ? { ...entry, caption: event.target.value } : entry)))} />
        <div className="image-field__row">
          <button type="button" className="mini-button" disabled={status.busy} onClick={() => move(index, -1)} aria-label="Move photo earlier">↑</button>
          <button type="button" className="mini-button" disabled={status.busy} onClick={() => move(index, 1)} aria-label="Move photo later">↓</button>
          <button type="button" className="mini-button mini-button--danger" disabled={status.busy} onClick={() => { if (window.confirm("Remove this photo from the gallery?")) void save(items.filter((_, position) => position !== index), "Photo removed."); }}>Remove</button>
        </div>
      </article>)}
    </div>
    {items.length > 0 && <div className="student-form-actions"><span /><button type="button" className="button button--burgundy" disabled={status.busy} onClick={() => void save(items, "Captions saved.")}>{status.busy ? "Saving…" : "Save captions"}</button></div>}
    <h3 style={{ marginTop: 18 }}>Add a photo or video</h3>
    <div className="form-grid">
      <div className="field field--wide"><span>Type</span><div className="image-field__row"><button type="button" className={fresh.type === "image" ? "button button--burgundy" : "mini-button"} onClick={() => setFresh({ type: "image", url: "", caption: fresh.caption })}>Photo</button><button type="button" className={fresh.type === "video" ? "button button--burgundy" : "mini-button"} onClick={() => setFresh({ type: "video", url: "", caption: fresh.caption })}>YouTube video</button></div></div>
      {fresh.type === "image"
        ? <ImageField label="New gallery photo" value={fresh.url} onChange={(url) => setFresh((current) => ({ ...current, url }))} folder="gallery" emptyLabel="No photo chosen" removeLabel="Clear" />
        : <div className="field field--wide"><label htmlFor="gallery-youtube"><span>YouTube link</span></label><input id="gallery-youtube" value={fresh.url} placeholder="https://www.youtube.com/watch?v=…" maxLength={300} onChange={(event) => setFresh((current) => ({ ...current, url: event.target.value }))} />{fresh.url && !freshId && <small role="alert" style={{ color: "#84223b" }}>That doesn’t look like a YouTube link.</small>}{freshId && <div className="image-field__preview" style={{ backgroundImage: `url("${youtubeThumbnail(freshId)}")`, width: "100%", height: 130, marginTop: 8 }}><span className="gallery-admin__badge">▶ Preview</span></div>}</div>}
      <label className="field field--wide"><span>Caption</span><input value={fresh.caption} maxLength={120} onChange={(event) => setFresh((current) => ({ ...current, caption: event.target.value }))} /></label>
    </div>
    <div className="student-form-actions"><span /><button type="button" className="button button--burgundy" disabled={status.busy || !freshReady || items.length >= 24} onClick={() => void status.run(async () => { const next = [...items, fresh]; await api("/api/admin/site-content", "PUT", { key: "site.gallery", value: { items: next } }); setItems(next); setFresh({ type: fresh.type, url: "", caption: "" }); return fresh.type === "video" ? "Video added to the gallery." : "Photo added to the gallery."; })}>{items.length >= 24 ? "Gallery is full (24)" : "Add to gallery"}</button></div>
  </section>;
}

function NewsTab({ announcements: initialNotices, events: initialEvents, campuses }: { announcements: Notice[]; events: EventItem[]; campuses: CampusOption[] }) {
  const [notices, setNotices] = useState(initialNotices);
  const [events, setEvents] = useState(initialEvents);
  const [form, setForm] = useState(blankNews);
  const status = useStatus(); const listStatus = useStatus();
  const campusName = (id: string | null) => campuses.find((campus) => campus.id === id)?.name ?? "Whole school";
  const editing = Boolean(form.id);

  async function save() {
    await status.run(async () => {
      const common = { kind: form.kind, title: form.title, campusId: form.campusId, published: form.published, imageUrl: form.imageUrl };
      if (form.kind === "announcement") {
        const payload = { ...common, body: form.body };
        const result = editing ? await api<{ announcement: Notice }>("/api/admin/news", "PATCH", { ...payload, id: form.id }) : await api<{ announcement: Notice }>("/api/admin/news", "POST", payload);
        setNotices((items) => editing ? items.map((item) => item.id === result.announcement.id ? result.announcement : item) : [result.announcement, ...items]);
      } else {
        const payload = { ...common, summary: form.summary, location: form.location, startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : "" };
        const result = editing ? await api<{ event: EventItem }>("/api/admin/news", "PATCH", { ...payload, id: form.id }) : await api<{ event: EventItem }>("/api/admin/news", "POST", payload);
        setEvents((items) => editing ? items.map((item) => item.id === result.event.id ? result.event : item) : [result.event, ...items]);
      }
      setForm(blankNews);
      return form.published ? "Saved and published on the website." : "Saved as a draft. It is not visible on the website yet.";
    });
  }
  const togglePublish = (kind: "announcement" | "event", id: string, published: boolean) => void listStatus.run(async () => {
    if (kind === "announcement") { const result = await api<{ announcement: Notice }>("/api/admin/news", "PATCH", { kind, id, published }); setNotices((items) => items.map((item) => item.id === id ? result.announcement : item)); }
    else { const result = await api<{ event: EventItem }>("/api/admin/news", "PATCH", { kind, id, published }); setEvents((items) => items.map((item) => item.id === id ? result.event : item)); }
    return published ? "Published." : "Moved back to drafts.";
  });
  const remove = (kind: "announcement" | "event", id: string) => { if (!window.confirm("Delete this item permanently?")) return; void listStatus.run(async () => { await api(`/api/admin/news?kind=${kind}&id=${id}`, "DELETE"); if (kind === "announcement") setNotices((items) => items.filter((item) => item.id !== id)); else setEvents((items) => items.filter((item) => item.id !== id)); if (form.id === id) setForm(blankNews); return "Deleted."; }); };

  return <>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />{editing ? "Editing" : "Create"}</p><h3>{editing ? "Edit item" : "Post news or an event"}</h3></div>
      {status.banner}
      <div className="form-grid">
        <label className="field"><span>Type</span><select value={form.kind} disabled={editing} onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value as "announcement" | "event" }))}><option value="announcement">News / announcement</option><option value="event">Upcoming event</option></select></label>
        <label className="field"><span>Shown for</span><select value={form.campusId} onChange={(event) => setForm((current) => ({ ...current, campusId: event.target.value }))}><option value="">Whole school</option>{campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}</select></label>
        <label className="field field--wide"><span>Title <b>*</b></span><input value={form.title} maxLength={180} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} /></label>
        <ImageField label="Picture (optional)" value={form.imageUrl} folder="news" emptyLabel="No picture" removeLabel="Remove picture" hint="Optional · JPG, PNG or WebP · max 4 MB" onChange={(url) => setForm((current) => ({ ...current, imageUrl: url }))} />
        {form.kind === "announcement"
          ? <label className="field field--wide"><span>Message <b>*</b></span><textarea rows={5} maxLength={8000} value={form.body} onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))} /></label>
          : <>
            <label className="field"><span>Date and time <b>*</b></span><input type="datetime-local" value={form.startsAt} onChange={(event) => setForm((current) => ({ ...current, startsAt: event.target.value }))} /></label>
            <label className="field"><span>Location</span><input value={form.location} maxLength={180} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} /></label>
            <label className="field field--wide"><span>Details</span><textarea rows={3} maxLength={2000} value={form.summary} onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))} /></label>
          </>}
      </div>
      <div className="student-form-actions">
        <label className="campus-active-toggle"><input type="checkbox" checked={form.published} onChange={(event) => setForm((current) => ({ ...current, published: event.target.checked }))} /><span>{form.published ? "Publish on the website" : "Save as draft"}</span></label>
        <span style={{ display: "flex", gap: 8 }}>{editing && <button type="button" className="button button--outline-academic" onClick={() => setForm(blankNews)}>Cancel</button>}<button type="button" className="button button--burgundy" disabled={status.busy} onClick={() => void save()}>{status.busy ? "Saving…" : editing ? "Save changes" : "Save"}</button></span>
      </div>
      <p className="site-hint">Events only appear on the website while their date is still in the future.</p>
    </section>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />News</p><h3>Announcements ({notices.length})</h3></div>
      {listStatus.banner}
      <div className="news-admin-list">{notices.length ? notices.map((item) => <article className="news-admin-item" key={item.id}><div><strong>{item.title}<span className={item.published ? "news-status" : "news-status news-status--draft"}>{item.published ? "Published" : "Draft"}</span></strong><small>{campusName(item.campusId)} · {new Date(item.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</small></div><div className="news-admin-item__actions"><button type="button" className="mini-button" onClick={() => { setForm({ ...blankNews, kind: "announcement", id: item.id, imageUrl: item.imageUrl ?? "", title: item.title, body: item.body, campusId: item.campusId ?? "", published: item.published }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button type="button" className="mini-button" onClick={() => togglePublish("announcement", item.id, !item.published)}>{item.published ? "Unpublish" : "Publish"}</button><button type="button" className="mini-button mini-button--danger" onClick={() => remove("announcement", item.id)}>Delete</button></div></article>) : <p className="site-hint">No announcements yet.</p>}</div>
    </section>
    <section className="site-card">
      <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Calendar</p><h3>Events ({events.length})</h3></div>
      <div className="news-admin-list">{events.length ? events.map((item) => <article className="news-admin-item" key={item.id}><div><strong>{item.title}<span className={item.published ? "news-status" : "news-status news-status--draft"}>{item.published ? "Published" : "Draft"}</span></strong><small>{campusName(item.campusId)} · {new Date(item.startsAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</small></div><div className="news-admin-item__actions"><button type="button" className="mini-button" onClick={() => { setForm({ ...blankNews, kind: "event", id: item.id, imageUrl: item.imageUrl ?? "", title: item.title, summary: item.summary, location: item.location ?? "", startsAt: toLocalInput(item.startsAt), campusId: item.campusId ?? "", published: item.published }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button type="button" className="mini-button" onClick={() => togglePublish("event", item.id, !item.published)}>{item.published ? "Unpublish" : "Publish"}</button><button type="button" className="mini-button mini-button--danger" onClick={() => remove("event", item.id)}>Delete</button></div></article>) : <p className="site-hint">No events yet.</p>}</div>
    </section>
  </>;
}

export function WebsiteManager(props: WebsiteManagerProps) {
  const tabs = [["identity", "Logo & overview"], ["images", "Landing page images"], ["news", "News & events"], ["gallery", "Gallery"]] as const;
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("identity");
  return <div className="site-admin">
    <div className="site-admin__tabs" role="tablist" aria-label="Website sections">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
    {tab === "identity" && <IdentityTab logoUrl={props.logoUrl} overview={props.overview} />}
    {tab === "images" && <ImagesTab initialSlides={props.slides} photos={props.photos} campusImages={props.campusImages} academicsImages={props.academicsImages} campuses={props.campuses} />}
    {tab === "gallery" && <GalleryTab gallery={props.gallery} />}
    {tab === "news" && <NewsTab announcements={props.announcements} events={props.events} campuses={props.campuses} />}
  </div>;
}
