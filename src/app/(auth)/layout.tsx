export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-xs font-semibold tracking-widest text-slate-500">SEGMENT ACCOUNTING</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">구분회계 시스템</h1>
        </div>
        <div className="card p-6">{children}</div>
      </div>
    </div>
  );
}
