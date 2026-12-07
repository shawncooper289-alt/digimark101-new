import { DeskCounts } from "@/components/studio/desk-counts"
import { StudioScreen } from "@/components/studio/screen"

export default function Page() {
  return (
    <div>
      <StudioScreen section="reports" />
      <DeskCounts />
    </div>
  )
}
