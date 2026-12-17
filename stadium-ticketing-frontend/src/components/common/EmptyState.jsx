import { SearchX } from "lucide-react";

export default function EmptyState({ title, description, action, icon: Icon = SearchX }) {
  return (
    <div className="customer-empty-state">
      <span className="customer-empty-state__icon"><Icon size={22} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
