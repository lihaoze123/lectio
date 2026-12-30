import { Text, mount } from "nsh";
import { t } from "../../src/ui/design/theme";

// Everything but the weights stays as it was, lists included.
mount(() => <Text>{[t.weight.medium, t.pilot.weight.heading, t.type.control.fontWeight, t.weight.regular, t.weight.bold, t.font.sans].join(" ")}</Text>);
