import CampusRegister from './CampusRegister';

export default function Library() {
  return (
    <CampusRegister
      title={['Library catalogue', 'पुस्तकालय सूची']}
      path="library/books"
      limit={['available_copies', 'total_copies']}
      fields={[
        ['isbn_or_code', 'ISBN / code', 'आईएसबीएन / कोड', 50],
        ['title', 'Title', 'शीर्षक', 200],
        ['author', 'Author', 'लेखक', 150],
        ['category', 'Category', 'श्रेणी', 80],
        ['total_copies', 'Total copies', 'कुल प्रतियाँ', 5, 'number'],
        ['available_copies', 'Available', 'उपलब्ध', 5, 'number'],
      ]}
    />
  );
}
