import * as yup from "yup";

function isValidDate(value) {

  const parsed = new Date(`${value}T00:00:00Z`);

  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function periodsOverlap(start, end, period) {
  return start <= period.end && end >= period.start;
}

const date = yup.string().test(
  "valid-date",
  "Enter a valid date.",
  value => !value || isValidDate(value)
);
  const departmentError = "Select a department.";


export const overtimePeriodValidation = yup.object({


departmentId: yup
  .number()
  .typeError(departmentError)
  .integer(departmentError)
  .positive(departmentError)
  .required(departmentError),

  start: date
    .required("Enter a start date.")
    .test(
      "not-future",
      "Overtime periods cannot start in the future.",
      (start, { options }) => {
        if (!isValidDate(start)) return true;

        return start <= options.context.today;
      }
    ),
/*parent is an object automatically provided by Yup that contains the fields of the object currently being validated.
In your overtime form, parent contains the form's values. */
  end: date
    .required("Enter an end date.")
    .test(
      "date-order",
      "End date must be on or after start date.",
      (end, { parent }) => {
        if (!isValidDate(parent.start) || !isValidDate(end))
          return true;

        return end >= parent.start;
      }
    )
    .test(
      "overlap",
      "These dates overlap another period for this department.",
      (end, { parent, options }) => {
        const { id, departmentId, start } = parent;
        const { periods } = options.context;

        if (!isValidDate(start) || !isValidDate(end) || start > end)
          return true;

        const overlaps = periods.some(period =>
          period.id !== id &&
          period.departmentId === departmentId &&
          periodsOverlap(start, end, period)
        );

        return !overlaps;
      }
    ),

  hours: yup
    .number()
    .transform((value, original) =>
      original === "" ? undefined : value
    )
    .typeError("Enter a valid number of hours.")
    .required("Enter allocated hours.")
    .min(0, "Hours cannot be negative.")
    .test(
      "finite",
      "Enter a valid number of hours.",
      value => value == null || Number.isFinite(value * 60)
    ),
});