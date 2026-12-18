import {
  Activity,
  BadgeDollarSign,
  Banknote,
  CalendarDays,
  BarChart3,
  ClipboardList,
  CreditCard,
  FileClock,
  Gift,
  LayoutDashboard,
  Map,
  QrCode,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";

export const sections = {
  customer: {
    label: "Fan space",
    title: "Customer",
    basePath: "/customer",
    icon: Ticket,
    navigation: [
      { label: "Overview", path: "/customer", icon: LayoutDashboard },
      { label: "Discover matches", path: "/customer/matches", icon: CalendarDays },
      { label: "Seat selection", path: "/customer/seating", icon: Map },
      { label: "Reservations", path: "/customer/reservations", icon: ClipboardList },
      { label: "Checkout", path: "/customer/checkout", icon: CreditCard },
      { label: "Payments", path: "/customer/payments", icon: Banknote },
      { label: "My tickets", path: "/customer/tickets", icon: Ticket },
      { label: "Loyalty points", path: "/customer/loyalty", icon: Gift },
      { label: "Ticket wallet", path: "/customer/wallet", icon: Wallet },
      { label: "Profile & settings", path: "/customer/profile", icon: Settings },
    ],
  },
  admin: {
    label: "Operations",
    title: "Administration",
    basePath: "/admin",
    icon: ShieldCheck,
    navigation: [
      { label: "Overview", path: "/admin", icon: LayoutDashboard, roles: ["SUPER_ADMIN","STADIUM_ADMIN","TICKETING_MANAGER","FINANCE_OFFICER","CUSTOMER_SUPPORT","REPORTING_OFFICER"] },
      { label: "Matches", path: "/admin/matches", icon: CalendarDays, roles: ["SUPER_ADMIN","TICKETING_MANAGER"] },
      { label: "Stadium & seats", path: "/admin/stadium", icon: Map, roles: ["SUPER_ADMIN","STADIUM_ADMIN","TICKETING_MANAGER"] },
      { label: "Ticket pricing", path: "/admin/pricing", icon: BadgeDollarSign, roles: ["SUPER_ADMIN","TICKETING_MANAGER"] },
      { label: "Discounts", path: "/admin/discounts", icon: Gift, roles: ["SUPER_ADMIN","TICKETING_MANAGER"] },
      { label: "Reservations", path: "/admin/reservations", icon: ClipboardList, roles: ["SUPER_ADMIN","TICKETING_MANAGER","CUSTOMER_SUPPORT"] },
      { label: "Payments", path: "/admin/payments", icon: CreditCard, roles: ["SUPER_ADMIN","FINANCE_OFFICER"] },
      { label: "Refunds", path: "/admin/refunds", icon: Banknote, roles: ["SUPER_ADMIN","FINANCE_OFFICER","CUSTOMER_SUPPORT"] },
      { label: "Customers", path: "/admin/customers", icon: Users, roles: ["SUPER_ADMIN","CUSTOMER_SUPPORT"] },
      { label: "Staff", path: "/admin/staff", icon: Users, roles: ["SUPER_ADMIN"] },
      { label: "Gate attendants", path: "/admin/gate-attendants", icon: QrCode, roles: ["SUPER_ADMIN"] },
      { label: "Reports", path: "/admin/reports", icon: BarChart3, roles: ["SUPER_ADMIN","FINANCE_OFFICER","REPORTING_OFFICER"] },
      { label: "Audit logs", path: "/admin/audit-logs", icon: FileClock, roles: ["SUPER_ADMIN","FINANCE_OFFICER","REPORTING_OFFICER"] },
    ],
  },
  gate: {
    label: "Gate attendance",
    title: "Gate Attendance",
    basePath: "/gate",
    icon: QrCode,
    navigation: [
      { label: "Gate Attendance", path: "/gate", icon: LayoutDashboard, roles: ["GATE_ATTENDANT", "SUPER_ADMIN"] },
      { label: "QR Scanner", path: "/gate/scanner", icon: QrCode, roles: ["GATE_ATTENDANT", "SUPER_ADMIN"] },
      { label: "Scan History", path: "/gate/scan-history", icon: FileClock, roles: ["GATE_ATTENDANT", "SUPER_ADMIN"] },
    ],
  },
};

export function getSectionPage(section, pageId) {
  const targetPath = `${sections[section].basePath}/${pageId}`;
  return sections[section].navigation.find((item) => item.path === targetPath);
}
