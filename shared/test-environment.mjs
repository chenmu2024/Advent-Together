export const TEST_DB_ID='9d309650-843e-4590-b0d1-2840481c44a5';
export const TEST_ORIGIN='https://payment-test.advent-together-a75.pages.dev';
export async function testDbVerified(db){try{return (await db.prepare('SELECT id FROM payment_test_identity WHERE id=?').bind(TEST_DB_ID).first())?.id===TEST_DB_ID}catch{return false}}
