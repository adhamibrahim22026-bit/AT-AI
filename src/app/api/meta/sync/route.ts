import { createDecipheriv, hkdfSync } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
const API_VERSION = process.env.META_API_VERSION || 'v26.0';
function decryptToken(row: any, secret: string) { const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32)); const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(row.token_iv, 'base64')); decipher.setAuthTag(Buffer.from(row.token_auth_tag, 'base64')); return Buffer.concat([decipher.update(Buffer.from(row.encrypted_access_token, 'base64')), decipher.final()]).toString('utf8'); }
async function graph(path: string, token: string) { const url = new URL(`https://graph.facebook.com/${API_VERSION}/${path}`); url.searchParams.set('access_token', token); const response = await fetch(url, { cache: 'no-store' }); const data = await response.json(); if (!response.ok || data.error) throw new Error(data.error?.message || 'Meta API request failed'); return data; }
export async function POST(request: NextRequest) {
 const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) return NextResponse.redirect(new URL('/login', request.url), 303);
 const { data: workspace } = await supabase.from('workspaces').select('id').eq('owner_id', user.id).limit(1).maybeSingle(); if (!workspace) return NextResponse.redirect(new URL('/dashboard?error=no_workspace', request.url), 303);
 const { data: connection } = await supabase.from('meta_connections').select('*').eq('workspace_id', workspace.id).eq('status', 'connected').order('created_at', { ascending: false }).limit(1).maybeSingle();
 if (!connection) return NextResponse.redirect(new URL('/dashboard?error=no_meta_token', request.url), 303);
 try {
  const secret = process.env.META_APP_SECRET; if (!secret) throw new Error('META_APP_SECRET is not configured.');
  const { data: tokenRows, error: tokenError } = await supabase.rpc('get_meta_token', { p_meta_connection_id: connection.id });
  const tokenRow = Array.isArray(tokenRows) ? tokenRows[0] : tokenRows;
  if (tokenError || !tokenRow) throw new Error('لم يتم العثور على رمز Meta داخل الخزنة الآمنة. أعد ربط الحساب.');
  const token = decryptToken(tokenRow, secret); const accountId = String(connection.meta_account_id).replace(/^act_/, '');
  const [campaignData, insightsData] = await Promise.all([graph(`act_${accountId}/campaigns?fields=id,name,status,objective,daily_budget&limit=100`, token), graph(`act_${accountId}/insights?level=campaign&fields=campaign_id,spend,impressions,clicks,reach,ctr,cpc,cpm&date_preset=last_30d&limit=500`, token)]);
  const insightMap = new Map((insightsData.data || []).map((item: any) => [item.campaign_id, item])); let synced = 0;
  for (const campaign of campaignData.data || []) { const insight: any = insightMap.get(campaign.id) || {}; const status = campaign.status === 'ACTIVE' ? 'active' : campaign.status === 'PAUSED' ? 'paused' : 'archived'; const row = { workspace_id: workspace.id, created_by: user.id, meta_campaign_id: campaign.id, meta_account_id: accountId, name: campaign.name, objective: campaign.objective || null, status, daily_budget: campaign.daily_budget ? Number(campaign.daily_budget) / 100 : null, currency: connection.currency || 'USD', spend: Number(insight.spend || 0), impressions: Number(insight.impressions || 0), clicks: Number(insight.clicks || 0), reach: Number(insight.reach || 0), ctr: Number(insight.ctr || 0), cpc: Number(insight.cpc || 0), cpm: Number(insight.cpm || 0), updated_at: new Date().toISOString() }; const result = await supabase.from('campaigns').upsert(row, { onConflict: 'workspace_id,meta_campaign_id' }); if (result.error) throw new Error('تعذر حفظ إحدى الحملات في قاعدة البيانات.'); synced++; }
  const target = new URL('/dashboard', request.url); target.searchParams.set('synced', String(synced)); return NextResponse.redirect(target, 303);
 } catch (error) { const target = new URL('/dashboard', request.url); target.searchParams.set('error', 'sync_failed'); target.searchParams.set('detail', (error instanceof Error ? error.message : 'فشل التحديث').slice(0, 140)); return NextResponse.redirect(target, 303); }
}
