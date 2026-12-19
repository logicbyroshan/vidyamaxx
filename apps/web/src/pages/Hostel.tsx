import CampusRegister from './CampusRegister';

export default function Hostel() {
  return (
    <CampusRegister
      title={['Hostel allocations', 'छात्रावास आवंटन']}
      path="hostel/allocations"

      fields={[
        ['hostel_block', 'Block', 'ब्लॉक', 80],
        ['room_number', 'Room', 'कमरा', 30],
        ['admission_number', 'Admission no.', 'प्रवेश संख्या', 50],
        ['student_name', 'Student', 'विद्यार्थी', 150],
        ['warden_name', 'Warden', 'वार्डन', 120],
        ['status', 'Status', 'स्थिति', 25],
      ]}
    />
  );
}
