import ResetForm from "@/components/ResetForm";
import Welcome from "@/components/Welcome";

export const metadata = { title: "Set a new password | Mitra" };

export default function Forgot() {
  return <Welcome><ResetForm /></Welcome>;
}
