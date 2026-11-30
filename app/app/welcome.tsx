import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/auth';
import { Landing } from '../src/components/Landing';

/** The marketing page as its own route, used after signing out. */
export default function Welcome() {
  const { user, loading } = useAuth();
  if (!loading && user) return <Redirect href="/" />;
  return <Landing />;
}
