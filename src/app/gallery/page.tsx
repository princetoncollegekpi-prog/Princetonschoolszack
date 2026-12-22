import { pageMetadata } from "@/lib/seo";
import { GalleryTile } from "@/components/gallery-tile";
import { PublicPage } from "@/components/public-page";
import { getSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/gallery", "Gallery", "Photographs of classroom learning, friendships and school life at Princeton Schools in Surulere, Lagos.");

export default async function GalleryPage() {
  const { gallery } = await getSiteContent();
  return (
    <PublicPage eyebrow="Princeton Moments" title={<>Our school,<br /><em>in pictures.</em></>} intro="A glimpse of classroom discovery, friendships and everyday achievement across our campuses.">
      <div className="gallery-grid">
        {gallery.map((item, index) => <GalleryTile key={`${item.url}-${index}`} item={item} />)}
      </div>
    </PublicPage>
  );
}
