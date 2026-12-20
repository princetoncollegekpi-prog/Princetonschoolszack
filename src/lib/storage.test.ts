import { describe, expect, it } from "vitest";
import { cleanImageUrl, detectImageType } from "@/lib/storage";

const bytes = (...values: number[]) => new Uint8Array([...values, ...new Array(16).fill(0)]);

describe("detectImageType", () => {
  it("recognises JPEG, PNG and WebP by content, not by file name", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47))).toBe("image/png");
    const webp = new Uint8Array(16); webp.set([0x52, 0x49, 0x46, 0x46], 0); webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(detectImageType(webp)).toBe("image/webp");
  });
  it("rejects scripts, SVG and other files renamed to look like images", () => {
    expect(detectImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<?php echo 1; ?> padded padded"))).toBeNull();
    expect(detectImageType(new Uint8Array(0))).toBeNull();
  });
});

describe("cleanImageUrl", () => {
  it("keeps https links and drops everything else", () => {
    expect(cleanImageUrl(" https://cdn.example.com/a.jpg ")).toBe("https://cdn.example.com/a.jpg");
    expect(cleanImageUrl("javascript:alert(1)")).toBe("");
    expect(cleanImageUrl("http://insecure.example.com/a.jpg")).toBe("");
    expect(cleanImageUrl("data:image/png;base64,AAAA")).toBe("");
    expect(cleanImageUrl(42)).toBe("");
  });
});
