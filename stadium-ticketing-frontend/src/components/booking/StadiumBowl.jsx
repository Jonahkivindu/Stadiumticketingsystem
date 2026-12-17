import { useMemo } from "react";
import StadiumPitch from "./StadiumPitch.jsx";
import StandCard from "./StandCard.jsx";

export default function StadiumBowl({ stands, selectedStandId, onSelectStand, disabled = false }) {
  const orderedStands = useMemo(
    () => [...stands].sort((first, second) => Number(first.displayOrder) - Number(second.displayOrder)),
    [stands],
  );

  return (
    <div className="stadium-map-scroll">
      <div className="stadium-bowl" role="group" aria-label="Select a stadium stand">
        <div className="stadium-bowl__outer" aria-hidden="true" />
        <div className="stadium-bowl__inner" aria-hidden="true" />
        <div className="stadium-bowl__track" aria-hidden="true" />
        <StadiumPitch />
        {orderedStands.map((stand, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(orderedStands.length, 1);
          const position = {
            x: 50 + Math.cos(angle) * 35,
            y: 50 + Math.sin(angle) * 34,
          };
          return (
            <StandCard
              key={stand.standId}
              stand={stand}
              position={position}
              active={String(stand.standId) === String(selectedStandId)}
              onSelect={onSelectStand}
              disabled={disabled}
            />
          );
        })}
      </div>
      <p className="stadium-map-caption">
        Stand positions follow the layout order supplied by the stadium. Seat names and availability are live.
      </p>
    </div>
  );
}
