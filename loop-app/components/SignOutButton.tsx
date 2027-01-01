'use client';

export default function SignOutButton() {
  return (
    <button
      type="button"
      className="underline"
      onClick={async () => {
        await fetch('/api/staff/session', { method: 'DELETE' });
        window.location.assign('/');
      }}
    >
      Sign out
    </button>
  );
}
