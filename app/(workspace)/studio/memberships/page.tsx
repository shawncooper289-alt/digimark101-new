import { RecordDesk } from "@/components/studio/record-desk"

export default function Page() {
  return (
    <div className="grid gap-12">
      <RecordDesk desk="membership_plans" />
      <RecordDesk desk="membership_enrollments" embedded />
    </div>
  )
}
