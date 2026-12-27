import { useEffect, useState } from "react";
import { Gift, Snowflake, Sparkles, X } from "lucide-react";
import "./ChristmasMagic.css";

// The seasonal treatment is active through December 31 in Nigeria (WAT).
// It switches off at midnight at the start of January 1, 2027.
const CHRISTMAS_EXPIRY = new Date("2027-01-01T00:00:00+01:00").getTime();

export default function ChristmasMagic() {
  const [visible, setVisible] = useState(() => Date.now() < CHRISTMAS_EXPIRY);

  useEffect(() => {
    const remaining = CHRISTMAS_EXPIRY - Date.now();
    if (remaining <= 0) {
      setVisible(false);
      return;
    }

    const expiryTimer = window.setTimeout(() => setVisible(false), remaining);
    return () => window.clearTimeout(expiryTimer);
  }, []);

  if (!visible) return null;

  return (
    <aside className="nl-christmas" aria-label="NaijaLancers Christmas celebration">
      <div className="nl-christmas__snow" aria-hidden="true">
        <Snowflake className="nl-christmas__flake nl-christmas__flake--one" />
        <Snowflake className="nl-christmas__flake nl-christmas__flake--two" />
        <Snowflake className="nl-christmas__flake nl-christmas__flake--three" />
      </div>
      <div className="nl-christmas__content">
        <span className="nl-christmas__gift" aria-hidden="true">
          <Gift />
        </span>
        <div className="nl-christmas__message">
          <p className="nl-christmas__eyebrow"><Sparkles aria-hidden="true" /> Season of opportunity</p>
          <p className="nl-christmas__headline">Merry Christmas from NaijaLancers!</p>
          <p className="nl-christmas__subline">Celebrating the talents, clients and creators building brighter futures together.</p>
        </div>
        <span className="nl-christmas__wish" aria-hidden="true">✦</span>
      </div>
      <button
        type="button"
        className="nl-christmas__close"
        onClick={() => setVisible(false)}
        aria-label="Dismiss Christmas celebration"
        title="Dismiss"
      >
        <X />
      </button>
    </aside>
  );
}
