import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

interface TicketStatusDonutProps {
  finished: number;
  pending: number;
  compact?: boolean;
}

export default function TicketStatusDonut({
  finished,
  pending,
  compact = false,
}: TicketStatusDonutProps) {
  const data = [
    { name: "Finished", value: finished, color: "#16a34a" },
    { name: "Pending", value: pending, color: "#f59e0b" },
  ];

  const total = finished + pending;

  return (
    <div
      className={`flex items-center ${
        compact ? "flex-nowrap gap-1" : "flex-col gap-3"
      }`}
    >
      <div
        className="shrink-0"
        style={{
          width: compact ? 52 : 160,
          height: compact ? 52 : 160,
        }}
      >
        {total === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            No data
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={compact ? 14 : 42}
                outerRadius={compact ? 21 : 62}
                paddingAngle={3}
                stroke="none"
              >
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="min-w-0 space-y-1 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-600" />
          <div>
            <p className="text-slate-500 dark:text-slate-400">Finished</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {finished}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
          <div>
            <p className="text-slate-500 dark:text-slate-400">Pending</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {pending}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
