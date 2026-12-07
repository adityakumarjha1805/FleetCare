const bcrypt = require('bcryptjs');
const pw = 'FleetCare123';

// Generate a hash with 12 rounds (same as the User model)
bcrypt.hash(pw, 12, (err, hash) => {
  if (err) { console.error(err); process.exit(1); }
  console.log('Generated hash:', hash);
  
  // Now measure comparison time
  const start = Date.now();
  bcrypt.compare(pw, hash, (err, result) => {
    console.log('bcrypt compare time:', Date.now() - start, 'ms');
    console.log('Match result:', result);
    process.exit(0);
  });
});