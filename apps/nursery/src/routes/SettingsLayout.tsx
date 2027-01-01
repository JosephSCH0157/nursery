import { canAccessAdminPanel } from "../lib/admin/adminPanel";
import { useContext, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useOutletContext } from "react-router-dom";
import { HenrySettings } from "../henry/HenrySettings";
import { tongsSupabase } from "../lib/supabase";
import { canManageOrgWorkspaceAccess, normalizeOrgRole } from "../features/orgs/types";
import { buildForgeRouteHref, parseForgeRouteContext } from "../lib/forge-route-context";
import type { AppShellContext } from "./AppShell";
import "./SettingsLayout.css";

function Administration({ userId, href }: { userId: string; href: (path: string) => string }) {
  const [admin, setAdmin] = useState(false);
  const [org, setOrg] = useState(false);
  const [admissions, setAdmissions] = useState(false);
  const [finance, setFinance] = useState(false);
  useEffect(() => {
    let active = true;
    const client = tongsSupabase as unknown as {
      rpc: (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    };
    void client.rpc("list_my_orgs").then(({ data, error }) => {
      if (active && !error && Array.isArray(data)) setAdmin(data.some(row => canAccessAdminPanel(row.my_org_role)));
      if (active && !error && Array.isArray(data)) setOrg(data.some(row => canManageOrgWorkspaceAccess(normalizeOrgRole(row.my_org_role))));
    });
    void client.rpc("list_beta_invitation_applications", {
      p_state: null, p_before_submitted_at: null, p_before_application_id: null, p_limit: 1,
    }).then(({ data, error }) => { if (active && !error && data) setAdmissions(true); });
    void client.rpc("is_platform_operator", { p_user_id: userId }).then(({ data, error }) => {
      if (active && !error && data === true) setFinance(true);
    });
    return () => { active = false; };
  }, [userId]);
  if (!org && !admin && !admissions && !finance) return null;
  return <article><h2>Administration</h2>
    {org && <Link to={href("/app/settings/org")}>Organization members &amp; permissions</Link>}
    {org && <Link to={href("/app/settings/org/teams")}>Organization teams</Link>}
    {admin && <Link to={href("/app/admin")}>Organization administration</Link>}
    {admissions && <Link to="/app/platform/admissions">Beta admissions</Link>}
    {finance && <Link to={href("/app/ledger?view=finance")}>Platform finance</Link>}
  </article>;
}

export default function SettingsLayout() {
  const shell = useOutletContext<AppShellContext>();
  const henry = useContext(HenrySettings);
  const location = useLocation();
  const home = location.pathname.replace(/\/$/, "") === "/app/settings";
  const workspace = shell.workspaces.find(row => row.id === shell.workspaceId);
  const href = (path: string) => buildForgeRouteHref(path, {
    workspaceId: workspace?.id ?? null, workpieceId: parseForgeRouteContext(location.search).workpieceId,
  });
  const account = (section: string) => href("/app/account?section=" + section);
  return <section className="settings-layout forge-directory">
    {home ? <h1>Settings</h1> : <Link to={href("/app/settings")}>← All settings</Link>}
    {home && shell.session && <div className="forge-directory-grid">
      <article><h2>Personal</h2><p>Only you</p>
        <Link to={account("profile")}>My Account · Profile</Link>
        <Link to={account("security")}>Security &amp; sign-in</Link>
        {workspace && <><p>Only you in {workspace.name}</p>
          <a href="#writing">Writing preferences</a>
          {henry?.workspace === workspace.id && <button onClick={henry.open}>Henry · Assistance &amp; tips</button>}</>}
        <Link to={href("/app/help")}>Display, accessibility &amp; recording help</Link>
      </article>
      <article><h2>Billing &amp; Usage</h2><p>Personal account</p>
        <Link to={account("plan")}>Plan, renewal &amp; billing</Link>
        <Link to={account("credits")}>Forge Credits</Link>
        <Link to={account("storage")}>Storage capacity &amp; usage</Link>
        {workspace && <><p>{workspace.name}</p>
          <Link to={account("usage")}>Anvil recognition minutes</Link>
          <Link to={href("/app/ledger?view=usage")}>Transaction history</Link></>}
      </article>
      <article><h2>Connections</h2><p>Personal authorizations</p>
        <Link to={account("connections")}>YouTube · Channel access</Link>
        {workspace && <button onClick={shell.openAiControls}>AI providers &amp; approvals · {workspace.name}</button>}
        <p>Review destination access in Quench. Rumble and Transistor use manual delivery.</p>
      </article>
      <article><h2>Workspace</h2>
        <button onClick={() => document.querySelector<HTMLElement>("#workspace-management select, #workspace-management button")?.focus()}>Manage workspaces</button>
        {workspace && <><p>Shared · {workspace.name}</p>
          <Link to={href("/app/tongs?mode=branding")}>Show identity &amp; brand assets</Link>
          <p>Your workspace role · {workspace.role}</p>
          <a href="#writing-policy">Writing &amp; AI policy</a>
          <p>This device · {workspace.name}</p>
          <Link to={href("/app/settings/storage")}>Device folders &amp; local mirrors</Link></>}
      </article>
      <Administration userId={shell.session.user.id} href={href} />
    </div>}
    <div className="settings-layout__content"><Outlet key={workspace?.id} context={shell} /></div>
  </section>;
}
