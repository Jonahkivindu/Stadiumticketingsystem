const STADIUM_TIME_ZONE = "Africa/Nairobi";

function getDateTimeParts(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STADIUM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  return Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
}

export function toStadiumDateTimeInput(value) {
  if (!value) return "";
  const parts = getDateTimeParts(value);
  if (!parts) return "";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function fromStadiumDateTimeInput(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid match date and time.");

  const [, year, month, day, hour, minute] = match.map(Number);
  const calendarCheck = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day ||
    calendarCheck.getUTCHours() !== hour ||
    calendarCheck.getUTCMinutes() !== minute
  ) {
    throw new Error("Enter a valid match date and time.");
  }

  const date = new Date(`${value}:00+03:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid match date and time.");
  return date.toISOString();
}

export function formatStadiumDateTime(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: STADIUM_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
