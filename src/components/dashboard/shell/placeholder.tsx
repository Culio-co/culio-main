import { EmptyState, PageBody, PageHeader } from "@/components/dashboard/kit/presentation"

export function Placeholder({ title }: { title: string }) {
  return (
    <PageBody>
      <PageHeader title={title} />
      <EmptyState
        title="Coming soon"
        body={`The ${title.toLowerCase()} workspace is being built.`}
      />
    </PageBody>
  )
}
