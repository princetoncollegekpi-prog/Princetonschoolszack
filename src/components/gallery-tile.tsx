"use client";

import { useState } from "react";
import type { GalleryItem } from "@/lib/site-content";
import { youtubeId, youtubeThumbnail } from "@/lib/youtube";

/** One gallery card. Photos show as-is; videos show their YouTube thumbnail and play inline when clicked. */
export function GalleryTile({ item }: { item: GalleryItem }) {
  const [playing, setPlaying] = useState(false);
  const label = item.caption || (item.type === "video" ? "Princeton Schools video" : "Princeton Schools photo");
  const id = item.type === "video" ? youtubeId(item.url) : "";
  return (
    <figure className="gallery-tile">
      {item.type === "video" && id ? (
        playing ? (
          <div className="gallery-tile__photo gallery-tile__video"><iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={label} allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
        ) : (
          <button type="button" className="gallery-tile__photo gallery-tile__play" aria-label={`Play video: ${label}`} style={{ backgroundImage: `url("${youtubeThumbnail(id)}")` }} onClick={() => setPlaying(true)}><span aria-hidden="true">▶</span><b>Video</b></button>
        )
      ) : (
        <div className="gallery-tile__photo" role="img" aria-label={label} style={{ backgroundImage: `url("${item.url}")` }} />
      )}
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
  );
}
