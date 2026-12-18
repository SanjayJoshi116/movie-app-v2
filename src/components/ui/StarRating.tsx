import { Rate } from "antd";

interface Props {
  value: number;
  onChange: (n: number) => void;
  max?: number;
}

// Picked stars take the theme's Rate starColor (antdTheme.ts): gold in dark, brass in light.
export function StarRating({ value, onChange, max = 10 }: Props) {
  return (
    <Rate
      count={max}
      value={value}
      onChange={onChange}
      // Star size and gap shrink on narrow phones (App.css), so ten stars stay on one line.
      className="star-rating"
    />
  );
}
