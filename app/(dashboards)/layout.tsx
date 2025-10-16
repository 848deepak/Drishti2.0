import Link from 'next/link';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="border-b bg-white">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center space-x-4">
          <Link href="/" className="font-semibold">Technicia</Link>
          <a href="/sos" className="text-sm text-slate-700">User</a>
          <a href="/responder" className="text-sm text-slate-700">Responder</a>
          <a href="/dash/fire" className="text-sm text-slate-700">Fire</a>
          <a href="/dash/police" className="text-sm text-slate-700">Police</a>
          <a href="/dash/hospital" className="text-sm text-slate-700">Hospital</a>
          <a href="/dash/ngo" className="text-sm text-slate-700">NGO</a>
          <a href="/admin" className="text-sm text-slate-700">Admin</a>
        </div>
      </nav>
      <main>{children}</main>
    </div>
  );
}


