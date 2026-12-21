// <table>: rows of cells whose column widths are measured from the content, as the browser does.
import { createContext, isValidElement, useCallback, useContext, useMemo, useState } from "react";
import { View } from "react-native";
import { applySiblingVariants, flatten } from "./children";
import { Box } from "./elements";

const TableContext = createContext(null);
const ColumnContext = createContext(0);

export function Table({ className, children, ...props }) {
  const [widths, setWidths] = useState([]);
  const measure = useCallback((i, w) => setWidths((prev) => {
    if ((prev[i] || 0) >= w - 0.5) return prev;
    const next = [...prev];
    next[i] = Math.ceil(w);
    return next;
  }), []);
  const value = useMemo(() => ({ widths, measure }), [widths, measure]);
  return <TableContext.Provider value={value}><Box tag="table" className={className} {...props}>{children}</Box></TableContext.Provider>;
}
export const Thead = (p) => <Box tag="thead" {...p} />;
export const Tbody = (p) => <Box tag="tbody" {...p} />;
export const Tfoot = (p) => <Box tag="tfoot" {...p} />;

export function Tr({ children, className = "", ...props }) {
  const cells = applySiblingVariants(flatten(children)).filter(isValidElement);
  let column = 0;
  return (
    <Box tag="tr" {...props} className={`${className} flex flex-row`}>
      {cells.map((cell, i) => {
        const at = column;
        column += Number(cell.props.colSpan) || 1;
        return <ColumnContext.Provider key={cell.key ?? i} value={at}>{cell}</ColumnContext.Provider>;
      })}
    </Box>
  );
}

function Cell({ tag, colSpan, className = "", defaults, children, ...props }) {
  const table = useContext(TableContext);
  const at = useContext(ColumnContext);
  const span = Number(colSpan) || 1;
  const width = span > 1 ? undefined : table?.widths[at];
  // First pass: natural width. Then every cell of the column takes the widest one.
  return (
    <View style={{ flexGrow: span > 1 ? 1 : width || 1, flexShrink: 0, minWidth: width, justifyContent: "center" }}>
      <View style={span > 1 ? undefined : width ? { minWidth: width } : { alignSelf: "flex-start", maxWidth: 260 }} onLayout={span > 1 ? undefined : (e) => table?.measure(at, Math.min(260, e.nativeEvent.layout.width))}>
        <Box tag={tag} className={className} defaults={defaults} {...props}>{children}</Box>
      </View>
    </View>
  );
}
const HEAD = { fontWeight: 700, textAlign: "left" };
export const Th = (p) => <Cell tag="th" defaults={HEAD} {...p} />;
export const Td = (p) => <Cell tag="td" {...p} />;
