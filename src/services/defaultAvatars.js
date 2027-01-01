const avatars = ['/images/avatars/vietnam-boy-v2.webp', '/images/avatars/vietnam-girl-v2.webp'];
const adminAvatar = '/images/avatars/admin-tet-2027.webp';
function avatarForGender(gender) { return avatars[gender === 'female' ? 1 : 0]; }
function validGender(gender) { return gender == null || gender === 'male' || gender === 'female'; }
function avatarFor(user) {
  const avatar = typeof user?.avatar === 'string' ? user.avatar.trim() : '';
  if (user?.role === 'admin' && (!avatar || avatar.startsWith('/images/avatars/'))) {
    return adminAvatar;
  }
  if (avatar === '/images/avatars/vietnam-boy-v1.webp') return avatars[0];
  if (avatar === '/images/avatars/vietnam-girl-v1.webp') return avatars[1];
  if (avatar) {
    const legacy = /^\/images\/avatars\/chibi-(lan|minh|an|mai)-v[12]\.svg$/.exec(avatar);
    if (!legacy) return avatar;
    return avatarForGender(user.gender || (['lan', 'mai'].includes(legacy[1]) ? 'female' : 'male'));
  }
  return user?.role === 'admin' ? adminAvatar : avatarForGender(user?.gender);
}
module.exports = { avatars, adminAvatar, avatarForGender, validGender, avatarFor };
