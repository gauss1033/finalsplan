import { Suspense } from "react";
import { BackLink, CourseView } from "./CourseView";

// /course/?id=… — course data lives in localStorage, so one static page serves every course
// (a static export can't pre-build a page per course id).
export default function CoursePage() {
  return (
    <Suspense fallback={<BackLink />}>
      <CourseView />
    </Suspense>
  );
}
