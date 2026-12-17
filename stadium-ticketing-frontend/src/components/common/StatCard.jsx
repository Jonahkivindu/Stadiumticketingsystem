import { Banknote, CalendarDays, CircleHelp, ClipboardList, Sparkles, Ticket } from "lucide-react";
import Card from "./Card.jsx";

const iconMap = { Banknote, CalendarDays, ClipboardList, Sparkles, Ticket };

export default function StatCard({ label, value, detail, icon, tone = "blue" }) {
  const Icon = iconMap[icon] || CircleHelp;

  return (
    <Card className="stat-card">
      <div className={`stat-card__icon stat-card__icon--${tone}`} aria-hidden="true">
        <Icon size={19} />
      </div>
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value}</p>
      <p className="stat-card__detail">{detail}</p>
    </Card>
  );
}
