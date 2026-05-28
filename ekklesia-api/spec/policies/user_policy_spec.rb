require 'rails_helper'

RSpec.describe UserPolicy, type: :policy do
  let(:ministry)       { create(:ministry) }
  let(:other_ministry) { create(:ministry) }
  let(:church)         { create(:church, ministry: ministry) }
  let(:other_church)   { create(:church, ministry: ministry) }

  def policy(user, record)
    described_class.new(user, record)
  end

  describe '#update?' do
    context 'superadmin' do
      let(:user) { create(:user, :superadmin) }

      it 'can update any user' do
        target = create(:user, :pastor, ministry: ministry, church: church)
        expect(policy(user, target).update?).to be true
      end
    end

    context 'lead_pastor' do
      let(:user) { create(:user, :lead_pastor, ministry: ministry) }

      it 'can update a pastor in the same ministry' do
        target = create(:user, :pastor, ministry: ministry, church: church)
        expect(policy(user, target).update?).to be true
      end

      it 'can update an assistant in the same ministry' do
        target = create(:user, :assistant, ministry: ministry, church: church)
        expect(policy(user, target).update?).to be true
      end

      it 'cannot update a user in another ministry' do
        target = create(:user, :pastor, ministry: other_ministry, church: create(:church, ministry: other_ministry))
        expect(policy(user, target).update?).to be false
      end

      it 'cannot update a superadmin' do
        target = create(:user, :superadmin)
        expect(policy(user, target).update?).to be false
      end

      it 'can update themselves' do
        expect(policy(user, user).update?).to be true
      end
    end

    context 'pastor' do
      let(:user) { create(:user, :pastor, ministry: ministry, church: church) }

      it 'can update an assistant in their own church' do
        target = create(:user, :assistant, ministry: ministry, church: church)
        expect(policy(user, target).update?).to be true
      end

      it 'cannot update an assistant in a different church' do
        target = create(:user, :assistant, ministry: ministry, church: other_church)
        expect(policy(user, target).update?).to be false
      end

      it 'cannot update another pastor' do
        target = create(:user, :pastor, ministry: ministry, church: church)
        expect(policy(user, target).update?).to be false
      end

      it 'can update themselves' do
        expect(policy(user, user).update?).to be true
      end
    end

    context 'assistant' do
      let(:user) { create(:user, :assistant, ministry: ministry, church: church) }

      it 'cannot update another user' do
        target = create(:user, :assistant, ministry: ministry, church: church)
        expect(policy(user, target).update?).to be false
      end

      it 'can update themselves' do
        expect(policy(user, user).update?).to be true
      end
    end
  end

  describe '#destroy?' do
    context 'superadmin' do
      let(:user) { create(:user, :superadmin) }

      it 'can destroy another user' do
        target = create(:user, :pastor, ministry: ministry, church: church)
        expect(policy(user, target).destroy?).to be true
      end

      it 'cannot destroy themselves' do
        expect(policy(user, user).destroy?).to be false
      end
    end

    context 'lead_pastor' do
      let(:user) { create(:user, :lead_pastor, ministry: ministry) }

      it 'can destroy a pastor in the same ministry' do
        target = create(:user, :pastor, ministry: ministry, church: church)
        expect(policy(user, target).destroy?).to be true
      end

      it 'can destroy an assistant in the same ministry' do
        target = create(:user, :assistant, ministry: ministry, church: church)
        expect(policy(user, target).destroy?).to be true
      end

      it 'cannot destroy a user in another ministry' do
        target = create(:user, :pastor, ministry: other_ministry, church: create(:church, ministry: other_ministry))
        expect(policy(user, target).destroy?).to be false
      end

      it 'cannot destroy a superadmin' do
        target = create(:user, :superadmin)
        expect(policy(user, target).destroy?).to be false
      end

      it 'cannot destroy themselves' do
        expect(policy(user, user).destroy?).to be false
      end
    end

    context 'pastor' do
      let(:user) { create(:user, :pastor, ministry: ministry, church: church) }

      it 'can destroy an assistant in their own church' do
        target = create(:user, :assistant, ministry: ministry, church: church)
        expect(policy(user, target).destroy?).to be true
      end

      it 'cannot destroy an assistant in a different church' do
        target = create(:user, :assistant, ministry: ministry, church: other_church)
        expect(policy(user, target).destroy?).to be false
      end

      it 'cannot destroy another pastor' do
        target = create(:user, :pastor, ministry: ministry, church: church)
        expect(policy(user, target).destroy?).to be false
      end

      it 'cannot destroy themselves' do
        expect(policy(user, user).destroy?).to be false
      end
    end

    context 'assistant' do
      let(:user) { create(:user, :assistant, ministry: ministry, church: church) }

      it 'cannot destroy another user' do
        target = create(:user, :assistant, ministry: ministry, church: church)
        expect(policy(user, target).destroy?).to be false
      end
    end
  end
end
