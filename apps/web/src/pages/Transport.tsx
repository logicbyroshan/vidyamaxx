import CampusRegister from './CampusRegister';

export default function Transport() {
  return (
    <CampusRegister
      title={['Transport routes', 'परिवहन मार्ग']}
      path="transport/routes"
      limit={['assigned_students_count', 'capacity']}
      fields={[
        ['route_code', 'Code', 'कोड', 40],
        ['route_name', 'Route', 'मार्ग', 150],
        ['vehicle_number', 'Vehicle', 'वाहन', 40],
        ['driver_name', 'Driver', 'चालक', 120],
        ['driver_phone', 'Phone', 'फ़ोन', 25, 'tel'],
        ['capacity', 'Seats', 'सीटें', 5, 'number'],
        ['assigned_students_count', 'Assigned', 'आवंटित', 5, 'number'],
      ]}
    />
  );
}
