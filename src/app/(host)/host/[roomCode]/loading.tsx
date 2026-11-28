import { Skeleton } from "@/components/ui/dialog";

export default function HostRoomLoading() {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Skeleton className="h-8 w-40" />
        <div className="surface rounded-card p-5">
          <Skeleton count={4} />
        </div>
      </div>
      <div className="space-y-5">
        <div className="surface rounded-card p-5">
          <Skeleton count={5} />
        </div>
        <div className="surface rounded-card p-5">
          <Skeleton count={3} />
        </div>
      </div>
    </div>
  );
}