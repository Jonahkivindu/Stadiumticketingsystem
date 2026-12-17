const steps = [
  { id: "seats", label: "Seats" },
  { id: "reservation", label: "Reservation" },
  { id: "payment", label: "Payment" },
  { id: "confirmation", label: "Confirmation" },
];

export default function CheckoutProgress({ activeStep }) {
  const activeIndex = steps.findIndex((step) => step.id === activeStep);

  return (
    <nav className="checkout-progress" aria-label="Checkout progress">
      <ol>
        {steps.map((step, index) => {
          const current = step.id === activeStep;
          const complete = index < activeIndex;
          return (
            <li
              key={step.id}
              className={[
                "checkout-progress__step",
                current ? "checkout-progress__step--current" : "",
                complete ? "checkout-progress__step--complete" : "",
              ].filter(Boolean).join(" ")}
              aria-current={current ? "step" : undefined}
            >
              <span>{complete ? "✓" : index + 1}</span>
              <strong>{step.label}</strong>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
