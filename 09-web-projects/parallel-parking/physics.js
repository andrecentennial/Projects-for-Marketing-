// How the car moves and what it can hit. No drawing in here, so it can be tested on its own.
// Distances are metres. The street runs up the screen: x grows to the right, y grows downward.
const Parking = (() => {
  const CAR = { length: 4.4, width: 1.8, wheelbase: 2.6, rear: 0.85 }; // rear = back bumper to back axle
  const STREET = { width: 10, height: 21, curb: 9.4, parkX: 8.25, middle: 9.6 };
  const MAX_STEER = 38 * Math.PI / 180;
  const LEVELS = [{ name: 'Easy', gap: 7.6 }, { name: 'Medium', gap: 6.6 }, { name: 'Tight', gap: 5.9 }];

  // The car's position is the middle of its back axle. heading 0 points up the screen.
  const start = () => ({ x: 5.6, y: 17, heading: 0, speed: 0 });

  // Front wheels steer and back wheels follow, which is why reversing swings the nose out.
  function step(car, steer, pedal, dt) {
    const target = pedal * (pedal < 0 ? 1.7 : 2.2);
    const change = (pedal ? 3.2 : 6) * dt;
    const speed = car.speed + Math.max(-change, Math.min(change, target - car.speed));
    const heading = car.heading + (speed / CAR.wheelbase) * Math.tan(steer * MAX_STEER) * dt;
    const middle = (car.heading + heading) / 2;
    return { x: car.x + Math.sin(middle) * speed * dt, y: car.y - Math.cos(middle) * speed * dt, heading, speed };
  }

  function box(cx, cy, heading, length = CAR.length, width = CAR.width) { // the four corners
    const fx = Math.sin(heading), fy = -Math.cos(heading);
    return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, s]) => [cx + fx * f * length / 2 - fy * s * width / 2, cy + fy * f * length / 2 + fx * s * width / 2]);
  }
  const centre = (car) => {
    const ahead = CAR.length / 2 - CAR.rear;
    return [car.x + Math.sin(car.heading) * ahead, car.y - Math.cos(car.heading) * ahead];
  };
  const carBox = (car) => box(...centre(car), car.heading);

  // Two boxes are apart if you can slide a straight line between them along any of their sides.
  function overlap(a, b) {
    for (const shape of [a, b]) {
      for (let i = 0; i < 4; i++) {
        const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % 4];
        const nx = y2 - y1, ny = x1 - x2;
        const along = (s) => s.map(([x, y]) => x * nx + y * ny);
        const pa = along(a), pb = along(b);
        if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
      }
    }
    return true;
  }

  function parkedCars(level) {
    const { gap } = LEVELS[level], half = gap / 2 + CAR.length / 2, { parkX, middle } = STREET;
    return [middle - half - 5.2, middle - half, middle + half, middle + half + 5.2].map((y) => box(parkX, y, 0));
  }

  const CARS = LEVELS.map((_, level) => parkedCars(level)); // they never move, so work them out once

  function hit(car, level) { // what the car is touching, or null
    const me = carBox(car);
    if (me.some(([x]) => x > STREET.curb)) return 'the curb';
    if (me.some(([x, y]) => x < 0.4 || y < 0 || y > STREET.height)) return 'the edge of the street';
    return CARS[level].some((other) => overlap(me, other)) ? 'a parked car' : null;
  }

  function parked(car, level) {
    const { gap } = LEVELS[level];
    const inGap = carBox(car).every(([x, y]) => x > STREET.parkX - CAR.width / 2 - 0.25 && Math.abs(y - STREET.middle) < gap / 2);
    return inGap && Math.abs(car.heading) < 7 * Math.PI / 180;
  }
  const curbGap = (car) => STREET.curb - Math.max(...carBox(car).map(([x]) => x));

  return { CAR, STREET, LEVELS, MAX_STEER, start, step, box, centre, carBox, overlap, parkedCars, hit, parked, curbGap };
})();

if (typeof module !== 'undefined') module.exports = Parking;
