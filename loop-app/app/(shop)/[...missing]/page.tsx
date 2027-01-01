import { notFound } from 'next/navigation';

// Two root layouts exist, so unknown addresses are sent to the shop's own 404 page here.
export default function Missing() {
  notFound();
}
