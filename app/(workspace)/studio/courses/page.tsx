import { RecordDesk } from "@/components/studio/record-desk"

export default function Page() {
  return (
    <div className="grid gap-12">
      <RecordDesk desk="courses" />
      <RecordDesk desk="course_lessons" embedded />
      <RecordDesk desk="course_enrollments" embedded />
    </div>
  )
}
