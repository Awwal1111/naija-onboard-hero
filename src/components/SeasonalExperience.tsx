import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays, Gift, Heart, PartyPopper, Sparkles, Star, Sun, X,
} from "lucide-react";
import "./SeasonalExperience.css";

type SeasonalEvent = {
  id: string;
  start: string;
  end: string;
  label: string;
  headline: string;
  message: string;
  theme: "new-year" | "valentine" | "easter" | "community" | "independence" | "black-friday" | "christmas" | "ramadan" | "eid";
};

const TIME_ZONE = "Africa/Lagos";

// Dates are evaluated in Nigeria time, not the visitor's device timezone.
// End dates are inclusive. Add confirmed lunar-calendar dates to LUNAR_EVENTS
// each year; Ramadan and Eid must not be guessed from an astronomical estimate.
const LUNAR_EVENTS: SeasonalEvent[] = [
  // Example for future annual updates:
  // { id: "ramadan-2027", start: "YYYY-MM-DD", end: "YYYY-MM-DD", label: "Ramadan", headline: "Ramadan Kareem", message: "Wishing our community a month of peace, reflection and generosity.", theme: "ramadan" },
  // { id: "eid-2027", start: "YYYY-MM-DD", end: "YYYY-MM-DD", label: "Eid", headline: "Eid Mubarak!", message: "Celebrating generosity, community and new opportunities together.", theme: "eid" },
];

function nigeriaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function easterSunday(year: number): Date {
  // Gregorian computus.
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, amount: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}

function lastFridayOfNovember(year: number): Date {
  const date = new Date(Date.UTC(year, 10, 30));
  date.setUTCDate(date.getUTCDate() - 1);
  while (date.getUTCDay() !== 5) date.setUTCDate(date.getUTCDate() - 1);
  return date;
}

function buildCalendar(year: number): SeasonalEvent[] {
  const easter = easterSunday(year);
  const blackFriday = lastFridayOfNovember(year);
  return [
    { id: "new-year", start: `${year}-01-01`, end: `${year}-01-03`, label: "New Year", headline: "A fresh year. Bigger opportunities!", message: "Here’s to new skills, meaningful work and success together.", theme: "new-year" },
    { id: "valentine", start: `${year}-02-13`, end: `${year}-02-15`, label: "Valentine’s Day", headline: "Celebrate the love of what you do.", message: "Share your talent, support a creator and build something meaningful.", theme: "valentine" },
    { id: "easter", start: dateKey(addDays(easter, -2)), end: dateKey(addDays(easter, 1)), label: "Easter", headline: "Wishing you a hopeful Easter.", message: "May this season bring renewed hope, kindness and fresh beginnings.", theme: "easter" },
    { id: "workers-day", start: `${year}-05-01`, end: `${year}-05-03`, label: "Workers’ Day", headline: "Today we celebrate your hard work.", message: "To every freelancer, professional and client: your work matters.", theme: "community" },
    { id: "childrens-day", start: `${year}-05-27`, end: `${year}-05-28`, label: "Children’s Day", headline: "Happy Children’s Day!", message: "Here’s to nurturing the creativity and potential of the next generation.", theme: "community" },
    { id: "democracy-day", start: `${year}-06-12`, end: `${year}-06-13`, label: "Democracy Day", headline: "Celebrating possibility and progress.", message: "A stronger future is built when everyone has the chance to contribute.", theme: "community" },
    { id: "independence", start: `${year}-10-01`, end: `${year}-10-03`, label: "Nigeria Independence", headline: "Happy Independence Day, Nigeria!", message: "Celebrating Nigerian talent, innovation and the people shaping our future.", theme: "independence" },
    { id: "black-friday", start: dateKey(blackFriday), end: dateKey(addDays(blackFriday, 3)), label: "Black Friday", headline: "A season for great opportunities.", message: "Discover services, support independent talent and make your next move.", theme: "black-friday" },
    { id: "christmas", start: `${year}-12-20`, end: `${year}-12-31`, label: "Christmas", headline: "Merry Christmas from NaijaLancers!", message: "Celebrating the talents, clients and creators building brighter futures together.", theme: "christmas" },
  ];
}

function activeSeason(today: string): SeasonalEvent | undefined {
  const year = Number(today.slice(0, 4));
  return [...buildCalendar(year), ...LUNAR_EVENTS]
    .filter((event) => today >= event.start && today <= event.end)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
}

function SeasonIcon({ theme }: { theme: SeasonalEvent["theme"] }) {
  const iconProps = { "aria-hidden": true as const };
  switch (theme) {
    case "valentine": return <Heart {...iconProps} />;
    case "new-year": return <PartyPopper {...iconProps} />;
    case "easter": return <Sun {...iconProps} />;
    case "independence": return <Star {...iconProps} />;
    case "black-friday": return <CalendarDays {...iconProps} />;
    case "christmas": return <Gift {...iconProps} />;
    default: return <Sparkles {...iconProps} />;
  }
}

export default function SeasonalExperience() {
  const [today, setToday] = useState(nigeriaDateKey);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    // Re-check at the next Nigeria midnight so a tab left open changes seasons.
    const updateDate = () => setToday(nigeriaDateKey());
    const timer = window.setInterval(updateDate, 60_000);
    updateDate();
    return () => window.clearInterval(timer);
  }, []);

  const season = useMemo(() => activeSeason(today), [today]);
  if (!season || dismissed === season.id) return null;

  return (
    <aside className={`nl-season nl-season--${season.theme}`} aria-label={`${season.label} celebration`}>
      <div className="nl-season__sparkles" aria-hidden="true">
        <span>✦</span><span>✧</span><span>✦</span>
      </div>
      <div className="nl-season__content">
        <span className="nl-season__icon"><SeasonIcon theme={season.theme} /></span>
        <div className="nl-season__message">
          <p className="nl-season__eyebrow">{season.label} <span aria-hidden="true">·</span> NaijaLancers</p>
          <p className="nl-season__headline">{season.headline}</p>
          <p className="nl-season__subline">{season.message}</p>
        </div>
      </div>
      <button
        type="button"
        className="nl-season__close"
        onClick={() => setDismissed(season.id)}
        aria-label={`Dismiss ${season.label} celebration`}
        title="Dismiss"
      >
        <X />
      </button>
    </aside>
  );
}
