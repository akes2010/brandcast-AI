'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
/** Loads the signed-in user's first organisation. Org switcher arrives with the agency phase. */
export function useOrg() {
  const r = useRouter(); const [org, setOrg] = useState<{ id: string; name: string; role: string } | null>(null);
  useEffect(() => { api('/v1/organisations').then(o => (o.length ? setOrg(o[0]) : r.push('/login'))).catch(() => r.push('/login')); }, [r]);
  return org;
}
