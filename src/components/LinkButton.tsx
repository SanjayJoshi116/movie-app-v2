import { Button, type ButtonProps } from "antd";
import { useNavigate } from "react-router-dom";
import { isPlainClick } from "./CardLink";

type LinkButtonProps = Omit<ButtonProps, "href" | "onClick"> & { to: string };

/**
 * An antd button that is a real link: `href` makes antd render an `<a>` (new
 * tab, copy address), and a plain click stays in the app through the router.
 */
export function LinkButton({ to, ...props }: LinkButtonProps) {
  const navigate = useNavigate();
  return (
    <Button
      {...props}
      href={to}
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        navigate(to);
      }}
    />
  );
}
