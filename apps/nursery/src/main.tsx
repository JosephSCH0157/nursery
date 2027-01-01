import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider, Navigate, Route, Routes } from "react-router-dom";
import "./index.css";
import "./styles/mobile-primitives.css";

import AppShell from "./routes/AppShell";

import { AboutForge, CalendarAlias, Help, ToolAlias } from "./routes/Help";
import "./routes/Directory.css";

import { seedTongsRequestTokenBridge } from "./lib/tongs-request-token";
import ForgeNoticeProvider from "./shell/notices/ForgeNoticeProvider";
import RouteFallback from "./components/RouteFallback";
import { EpisodeWorkspaceProvider } from "./workspace/EpisodeWorkspaceContext";
import EpisodeWorkspaceShell from "./shell/EpisodeWorkspaceShell";
import { HenryRouteBoundary } from "./henry/HenryRouteBoundary";
import AdmissionBoundary from "./components/AdmissionBoundary";

const SubscriptionsRoute = lazy(() => import("./routes/Subscriptions"));
const ForgeHub = lazy(() => import("./routes/ForgeHub"));
const AnvilRoute = lazy(() => import("./routes/Anvil"));
const IronMineRoute = lazy(() => import("./routes/IronMine"));
const MobilePrimitivesDemo = lazy(() => import("./routes/MobilePrimitivesDemo"));
const Login = lazy(() => import("./routes/Login"));
const Signup = lazy(() => import("./routes/Signup"));
const ResetPassword = lazy(() => import("./routes/ResetPassword"));
const AuthCallback = lazy(() => import("./routes/AuthCallback"));
const TongsRoute = lazy(() => import("./routes/Tongs"));
const BarstockRoute = lazy(() => import("./routes/Barstock"));
const BellowsJoin = lazy(() => import("./routes/BellowsJoin"));
const BellowsStandalone = lazy(() => import("./routes/BellowsStandalone"));
const HearthRoute = lazy(() => import("./routes/Hearth"));
const HearthStandalone = lazy(() => import("./routes/HearthStandalone"));
const QuenchRoute = lazy(() => import("./routes/Quench"));
const LedgerRoute = lazy(() => import("./routes/Ledger"));
const SettingsHome = lazy(() => import("./routes/SettingsHome"));
const SettingsLayout = lazy(() => import("./routes/SettingsLayout"));
const SettingsOrg = lazy(() => import("./routes/SettingsOrg"));
const SettingsOrgTeams = lazy(() => import("./routes/SettingsOrgTeams"));
const SettingsStorage = lazy(() => import("./routes/SettingsStorage"));
const AdminRoute = lazy(() => import("./routes/Admin"));
const HammerRoute = lazy(() => import("./routes/Hammer"));
const HammerDevCardsRoute = lazy(() => import("./routes/HammerDevCards"));
const HammerCleanupGoldenRoute = lazy(() => import("./routes/HammerCleanupGolden"));
const HammerEditorRoute = lazy(() => import("./routes/HammerEditor"));
const HammerEditorHarnessRoute = lazy(() => import("./routes/HammerEditorHarness"));
const HammerLaunchStubRoute = lazy(() => import("./routes/HammerLaunchStub"));
const HammerRelinkRoute = lazy(() => import("./routes/HammerRelink"));
const HammerStandalone = lazy(() => import("./routes/HammerStandalone"));
const HammerAcceptanceRoute = lazy(() => import("./routes/HammerAcceptance"));
const InvitationWelcome = lazy(() => import("./routes/InvitationWelcome"));
const PlatformAdmissions = lazy(() => import("./routes/PlatformAdmissions"));

seedTongsRequestTokenBridge();

function withRouteFallback(element: React.ReactNode, label: string) {
  return (
    <Suspense fallback={<RouteFallback label={label} />}>
      {element}
    </Suspense>
  );
}

const router = createBrowserRouter([{ path: "*", element: (
      <EpisodeWorkspaceProvider>
      <ForgeNoticeProvider>
      <AdmissionBoundary>
        <HenryRouteBoundary>
        <Routes>
          <Route path="/login" element={withRouteFallback(<Login />, "Opening Podcasters Forge…")} />
          <Route path="/signup" element={withRouteFallback(<Signup />, "Opening Podcasters Forge…")} />
          <Route path="/auth/callback" element={withRouteFallback(<AuthCallback />, "Opening Podcasters Forge…")} />
          <Route path="/auth/callback/recovery" element={withRouteFallback(<AuthCallback />, "Opening Podcasters Forge…")} />
          <Route path="/reset-password" element={withRouteFallback(<ResetPassword />, "Opening Podcasters Forge…")} />
          <Route path="/welcome/invitation" element={withRouteFallback(<InvitationWelcome />, "Loading invitation...")} />
          <Route path="/app/hammer/acceptance" element={withRouteFallback(<HammerAcceptanceRoute />, "Loading Hammer acceptance...")} />

          <Route
            path="/app"
            element={<AppShell />}
          >
            <Route index element={withRouteFallback(<ForgeHub />, "Opening Podcasters Forge…")} />
            <Route path="anvil" element={withRouteFallback(<AnvilRoute />, "Opening Podcasters Forge…")} />
            <Route path="bellows" element={<ToolAlias to="/apps/bellows" />} />
            <Route path="anvil/help" element={<Help />} />
            <Route path="anvil/settings" element={<Help />} />
            <Route path="hearth" element={withRouteFallback(<HearthRoute />, "Loading Hearth...")} />
            <Route path="tongs" element={withRouteFallback(<TongsRoute />, "Loading Tongs...")} />
            <Route path="quench" element={withRouteFallback(<QuenchRoute />, "Loading Quench...")} />
            <Route path="ledger" element={withRouteFallback(<LedgerRoute />, "Loading Ledger...")} />
            <Route path="iron-mine" element={withRouteFallback(<IronMineRoute />, "Opening Podcasters Forge…")} />
            <Route path="barstock/*" element={withRouteFallback(<BarstockRoute />, "Loading Barstock...")} />
            <Route path="bar-stock/*" element={withRouteFallback(<BarstockRoute />, "Loading Barstock...")} />
            <Route path="calendar" element={<CalendarAlias />} />
            <Route path="subscriptions" element={withRouteFallback(<SubscriptionsRoute />, "Opening Podcasters Forge…")} />
            <Route path="account" element={withRouteFallback(<SubscriptionsRoute />, "Opening Podcasters Forge…")} />
            <Route path="about" element={<AboutForge />} />
            <Route path="help" element={<Help />} />
            <Route path="admin" element={withRouteFallback(<AdminRoute />, "Loading Admin...")} />
            <Route path="platform/admissions" element={withRouteFallback(<PlatformAdmissions />, "Loading beta admissions...")} />
            <Route path="mobile-demo" element={withRouteFallback(<MobilePrimitivesDemo />, "Opening Podcasters Forge…")} />
            <Route path="settings" element={withRouteFallback(<SettingsLayout />, "Loading Settings...")}>
              <Route index element={withRouteFallback(<SettingsHome />, "Loading Settings...")} />
              <Route path="org" element={withRouteFallback(<SettingsOrg />, "Loading Organization Settings...")} />
              <Route path="org/teams" element={withRouteFallback(<SettingsOrgTeams />, "Loading Team Settings...")} />
              <Route path="org/teams/:teamId" element={withRouteFallback(<SettingsOrgTeams />, "Loading Team Settings...")} />
              <Route path="storage" element={withRouteFallback(<SettingsStorage />, "Loading Storage Settings...")} />
            </Route>
          </Route>

            <Route
              path="/app/hammer"
              element={withRouteFallback(
                <EpisodeWorkspaceShell><HammerStandalone /></EpisodeWorkspaceShell>,
                "Loading Hammer...",
              )}
            >
              <Route index element={withRouteFallback(<HammerRoute />, "Loading Hammer...")} />
              <Route path="editor" element={withRouteFallback(<HammerEditorRoute />, "Loading Hammer Editor...")} />
              {import.meta.env.DEV ? (
                <>
                  <Route path="dev/editor" element={withRouteFallback(<HammerEditorHarnessRoute />, "Loading Hammer Dev Harness...")} />
                  <Route path="dev/launch" element={withRouteFallback(<HammerLaunchStubRoute />, "Loading Hammer Dev Launch...")} />
                  <Route path="dev/cards" element={withRouteFallback(<HammerDevCardsRoute />, "Loading Hammer Dev Cards...")} />
                  <Route path="dev/golden-cleanup" element={withRouteFallback(<HammerCleanupGoldenRoute />, "Loading Hammer Golden Cleanup...")} />
                  <Route path="dev/relink" element={withRouteFallback(<HammerRelinkRoute />, "Loading Hammer Dev Relink...")} />
                </>
              ) : null}
            </Route>

          <Route
            path="/apps/hearth"
            element={withRouteFallback(
              <EpisodeWorkspaceShell><HearthStandalone /></EpisodeWorkspaceShell>,
              "Loading Hearth...",
            )}
          />
          <Route path="/apps/bellows/join/:sessionId" element={withRouteFallback(<BellowsJoin />, "Loading Bellows guest entry...")} />
          <Route path="/apps/bellows" element={withRouteFallback(<EpisodeWorkspaceShell><BellowsStandalone /></EpisodeWorkspaceShell>, "Loading Bellows...")} />
          <Route path="/bellows/join/:sessionId" element={withRouteFallback(<BellowsJoin />, "Loading Bellows guest entry...")} />
          <Route path="/bellows" element={<ToolAlias to="/apps/bellows" />} />
          <Route path="/hearth" element={<ToolAlias to="/apps/hearth" />} />

          <Route path="/" element={<Navigate to="/app" replace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
        </HenryRouteBoundary>
      </AdmissionBoundary>
      </ForgeNoticeProvider>
      </EpisodeWorkspaceProvider>
)}]);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
