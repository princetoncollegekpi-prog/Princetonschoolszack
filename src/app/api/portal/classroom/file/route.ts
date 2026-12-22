import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { classroomPosts } from "@/db/schema";
import { isUuid } from "@/lib/admin-guard";
import { classroomStaff } from "@/lib/classroom-access";
import { signedClassFileUrl } from "@/lib/storage";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

/** Pupils get files for their own class; staff for classes they teach or manage. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  const [post] = isUuid(id) ? await db.select().from(classroomPosts).where(eq(classroomPosts.id, id)) : [];
  const campus = request.nextUrl.searchParams.get("campus");
  let allowed = false;
  if (post && campus) {
    const c = await classroomStaff(campus);
    allowed = !!c && c.pairs.some((p) => p.classArmId === post.classArmId && p.subjectId === post.subjectId);
  } else if (post) {
    const session = await getStudentSession();
    allowed = !!session && session.student.classArmId === post.classArmId;
  }
  if (!post?.filePath || !allowed) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const url = await signedClassFileUrl(post.filePath, post.fileName ?? "file");
  return url ? NextResponse.redirect(url) : NextResponse.json({ error: "The file is unavailable right now." }, { status: 502 });
}
