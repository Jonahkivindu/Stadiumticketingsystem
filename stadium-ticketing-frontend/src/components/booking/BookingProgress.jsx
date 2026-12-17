const steps = [
  { id: "seats", label: "Select seats" },
  { id: "review", label: "Review reservation" },
  { id: "checkout", label: "Checkout" },
];

export default function BookingProgress({ activeStep }) {
  const activeIndex = steps.findIndex((step) => step.id === activeStep);

  return (
    <nav className="booking-progress" aria-label="Booking progress">
      <ol>
        {steps.map((step, index) => {
          const isCurrent = step.id === activeStep;
          const isComplete = activeIndex > index;
          return (
            <li
              key={step.id}
              className={[
                "booking-progress__step",
                isCurrent ? "booking-progress__step--current" : "",
                isComplete ? "booking-progress__step--complete" : "",
              ].filter(Boolean).join(" ")}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span>{isComplete ? "✓" : index + 1}</span>
              <strong>{step.label}</strong>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
