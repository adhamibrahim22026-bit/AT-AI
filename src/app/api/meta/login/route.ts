import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
const REDIRECT_URI = process.env.META_REDIRECT_URI || 'https://at-ai-abrahemjasim2004-2855.vercel.app/api/meta/callback';
export async function GET(request: Request) {
 const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
 if (!user) return NextResponse.redirect(new URL('/login?message=سجّل الدخول أولاً', request.url));
 const { data: ownedWorkspace } = await supabase.from('workspaces').select('id').eq('owner_id', user.id).limit(1).maybeSingle();
 if (!ownedWorkspace) return NextResponse.redirect(new URL('/dashboard?error=owner_required', request.url));
 if (process.env.NODE_ENV !== 'production' || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production')) return NextResponse.redirect(new URL('/dashboard?error=meta_oauth_production_only', request.url));
 const appId = process.env.META_APP_ID; if (!appId || !process.env.META_APP_SECRET) return NextResponse.redirect(new URL('/dashboard?error=meta_config', request.url));
 const state = randomBytes(32).toString('hex');
 const url = new URL('https://www.facebook.com/v26.0/dialog/oauth');
 url.searchParams.set('client_id', appId); url.searchParams.set('redirect_uri', REDIRECT_URI); url.searchParams.set('state', state); url.searchParams.set('response_type', 'code');
 url.searchParams.set('scope', 'ads_management,ads_read,business_management,pages_show_list,pages_read_engagement,instagram_basic');
 url.searchParams.set('auth_type', 'rerequest');
 const response = NextResponse.redirect(url); response.cookies.set('at_meta_oauth_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 600 }); return response;
}
