import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "calendar" | "secondary" | "admin" | "danger";
type Size = "sm" | "md" | "lg" | "xl";

const base =
  "rounded-md font-bold cursor-pointer transition-colors " +
  "disabled:opacity-50 disabled:cursor-default";

const sizes: Record<Size, string> = {
  // the font size lives here (not in base) so a size can change it without clashing classes
  sm: "py-0.5 px-1.5 text-xsmall leading-tight",    // compact secondary actions (Add to calendar)
  md: "py-2 px-4 text-control",    // Navbar, Profile (par défaut)
  lg: "py-2.5 px-4 text-control",  // formulaires : même hauteur que les inputs
  xl: "py-4 px-8 text-control",    // grand bouton (Search)
};

const variants: Record<Variant, string> = {
  primary: "bg-brand hover:bg-brand-hover text-white",
  calendar: "bg-brand/5 border border-brand/30 text-brand hover:text-brand/80",   // soft brand tint (Add to calendar)
  secondary: "border border-border text-center hover:bg-surface",
  admin: "bg-admin hover:bg-admin-hover text-white",
  danger: "bg-danger hover:bg-danger/90 text-white",
};

// Pour les <Link>/<NavLink> qui doivent ressembler à un bouton
export function buttonClass(variant: Variant = "primary", size: Size = "md", className = "")
{
  return `${base} ${sizes[size]} ${variants[variant]} ${className}`.trim();
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

export default function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}
