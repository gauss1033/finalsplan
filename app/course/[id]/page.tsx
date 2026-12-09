import { Suspense } from "react";
import { BackLink, CourseView } from "./CourseView";

// Course data lives in localStorage, so the page shell is static and the view renders on the client.
export default function CoursePage() {
  return (
    <Suspense fallback={<BackLink />}>
      <CourseView />
    </Suspense>
  );
}
