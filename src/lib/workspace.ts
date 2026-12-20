import type { createClient } from '@/lib/supabase/server';

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;
type Workspace = { id: string; name?: string; owner_id?: string };

const ROLE_LEVEL: Record<string, number> = {
  member: 1,
  analyst: 1,
  manager: 2,
  admin: 3,
  owner: 4,
};

export async function resolveWorkspace(
  supabase: ServerSupabaseClient,
  userId: string,
): Promise<{ workspace: Workspace; role: string } | null> {
  const { data: ownedWorkspace } = await supabase
    .from('workspaces')
    .select('id,name,owner_id')
    .eq('owner_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (ownedWorkspace) return { workspace: ownedWorkspace, role: 'owner' };

  const { data: membership } = await supabase
    .from('workspace_members')
    .select('workspace_id,role')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!membership) return null;

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id,name,owner_id')
    .eq('id', membership.workspace_id)
    .maybeSingle();

  return workspace ? { workspace, role: membership.role } : null;
}

export function hasWorkspaceRole(role: string, minimumRole: 'member' | 'manager' | 'admin' = 'member') {
  return (ROLE_LEVEL[role] || 0) >= (ROLE_LEVEL[minimumRole] || 0);
}
