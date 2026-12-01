import { RecordDesk } from "@/components/studio/record-desk"
import { StudioScreen } from "@/components/studio/screen"

export default function Page() {
  return (
    <div className="grid gap-12">
      <StudioScreen section="campaigns" />
      <RecordDesk desk="sequences" embedded />
    </div>
  )
}
