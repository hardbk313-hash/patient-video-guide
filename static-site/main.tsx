import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { PortalApp } from "../src/components/PortalApp";
import { RegisterSW } from "../src/components/RegisterSW";
import { StaffApp } from "../src/components/StaffApp";
import "../src/app/globals.css";

function StaticRoot() {
  const [staff, setStaff] = useState(() => window.location.hash.startsWith("#/staff"));
  useEffect(() => {
    const sync = () => setStaff(window.location.hash.startsWith("#/staff"));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return (
    <>
      <RegisterSW />
      {staff ? <StaffApp /> : <PortalApp />}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StaticRoot />
  </StrictMode>,
);
