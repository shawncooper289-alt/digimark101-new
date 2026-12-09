import { RecordDesk } from "@/components/studio/record-desk"

export default function Page() {
  return (
    <div className="grid gap-12">
      <RecordDesk desk="ad_campaigns" />
      <RecordDesk desk="ad_creatives" embedded />
    </div>
  )
}
