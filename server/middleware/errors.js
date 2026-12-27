// Turns errors into clear JSON messages. Most business rules live in the
// database (constraints and triggers), so their errors are translated here.
class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const checkMessages = {
  ck_country_iso: 'ISO code must be two capital letters.',
  ck_vessel_imo: 'IMO number must have exactly 7 digits.',
  ck_vessel_mmsi: 'MMSI must have exactly 9 digits.',
  ck_vessel_tonnage: 'Gross tonnage must be greater than zero.',
  ck_vessel_year: 'Build year must be between 1900 and 2100.',
  ck_ownership_dates: 'End date cannot be before the start date.',
  ck_ping_lat: 'Latitude must be between -90 and 90.',
  ck_ping_lon: 'Longitude must be between -180 and 180.',
  ck_ping_speed: 'Speed must be between 0 and 80 knots.',
  ck_ping_heading: 'Heading must be from 0 to 359.99.',
  ck_zone_lat: 'Minimum latitude must be below maximum latitude (range -90 to 90).',
  ck_zone_lon: 'Minimum longitude must be below maximum longitude (range -180 to 180).',
  ck_zone_silence: 'Allowed silence must be more than zero hours.',
  ck_port_lat: 'Latitude must be between -90 and 90.',
  ck_port_lon: 'Longitude must be between -180 and 180.',
  ck_visit_times: 'Departure must be after arrival.',
  ck_setting_positive: 'The value cannot be negative.',
};

function translate(error) {
  switch (error.code) {
    case 'ER_SIGNAL_EXCEPTION':            // raised by our own triggers and procedures
      return [400, `${error.sqlMessage}.`];
    case 'ER_CHECK_CONSTRAINT_VIOLATED': {
      const name = /'([^']+)'/.exec(error.sqlMessage)?.[1];
      return [400, checkMessages[name] || 'A value is outside the allowed range.'];
    }
    case 'ER_DUP_ENTRY':
      return [409, 'A record with the same unique value already exists.'];
    case 'ER_NO_REFERENCED_ROW_2':
      return [400, 'A selected record does not exist any more. Reload the page and try again.'];
    case 'ER_ROW_IS_REFERENCED_2':
      return [409, 'This record is used by other records, so it cannot be deleted.'];
    case 'ER_BAD_NULL_ERROR':
    case 'ER_NO_DEFAULT_FOR_FIELD':
      return [400, 'A required field is empty.'];
    case 'WARN_DATA_TRUNCATED':
    case 'ER_WARN_DATA_OUT_OF_RANGE':
    case 'ER_TRUNCATED_WRONG_VALUE':
    case 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD':
    case 'ER_DATA_TOO_LONG':
      return [400, 'A value has the wrong format or is too long.'];
    default:
      return null;
  }
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof AppError) return res.status(error.status).json({ error: error.message });
  const known = translate(error);
  if (known) return res.status(known[0]).json({ error: known[1] });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The file is too large (10 MB limit).' });
  console.error(error);
  return res.status(500).json({ error: 'Something went wrong on the server. See the server window for details.' });
}

module.exports = { AppError, errorHandler };
