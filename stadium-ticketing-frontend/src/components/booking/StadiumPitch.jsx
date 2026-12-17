export default function StadiumPitch() {
  return (
    <div className="stadium-pitch" aria-label="Pitch">
      <span className="stadium-pitch__halfway" />
      <span className="stadium-pitch__circle" />
      <span className="stadium-pitch__box stadium-pitch__box--left" />
      <span className="stadium-pitch__box stadium-pitch__box--right" />
      <span className="stadium-pitch__goal stadium-pitch__goal--left" />
      <span className="stadium-pitch__goal stadium-pitch__goal--right" />
    </div>
  );
}
