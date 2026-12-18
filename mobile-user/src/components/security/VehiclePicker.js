import { Car } from "lucide-react-native";
import { DashedNote, Chip, ChipRow } from "./ui";

/** Any number of the owner's vehicles (web pages/Drivers.jsx VehiclePicker). */
export default function VehiclePicker({ vehicles, value, onChange }) {
  if (!vehicles.length) return <DashedNote>No vehicles yet. You can add one from My tags and link it later.</DashedNote>;
  return (
    <ChipRow>
      {vehicles.map((v) => {
        const on = value.includes(v.id);
        return <Chip key={v.id} icon={Car} label={v.label} note={v.vehicle?.plateNo} active={on} onPress={() => onChange(on ? value.filter((x) => x !== v.id) : [...value, v.id])} />;
      })}
    </ChipRow>
  );
}
